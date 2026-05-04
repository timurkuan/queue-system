const router = require('express').Router();
const { v4: uuidv4 } = require('uuid');
const pool = require('../db/pool');

// POST /api/tickets — take a number
router.post('/', async (req, res) => {
  const { department_id, phone } = req.body;
  if (!department_id) return res.status(400).json({ error: 'Не указано направление' });

  // Client token from cookie or generate new
  let clientToken = req.cookies?.client_token;
  if (!clientToken) {
    clientToken = uuidv4();
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Check department exists and is active
    const deptRes = await client.query(
      'SELECT * FROM departments WHERE id=$1 AND is_active=true', [department_id]
    );
    if (!deptRes.rows.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Направление не найдено или недоступно' });
    }
    const dept = deptRes.rows[0];

    // Check one-ticket-per-person setting
    const setting = await client.query(
      "SELECT value FROM settings WHERE key='one_ticket_per_person'"
    );
    const oneTicket = setting.rows[0]?.value === 'true';

    if (oneTicket && clientToken) {
      const existing = await client.query(`
        SELECT t.* FROM tickets t
        WHERE t.client_token = $1
          AND t.status IN ('waiting','called','serving')
          AND t.created_at::date = CURRENT_DATE
      `, [clientToken]);
      if (existing.rows.length) {
        await client.query('ROLLBACK');
        // Return the existing ticket info
        const t = existing.rows[0];
        const pos = await getPosition(client, t.id, t.department_id);
        res.cookie('client_token', clientToken, { maxAge: 86400000, httpOnly: true, sameSite: 'lax' });
        return res.json({ ticket: t, position: pos, existing: true });
      }
    }

    // Get/create counter for today
    await client.query(`
      INSERT INTO queue_counters (department_id, date, last_number)
      VALUES ($1, CURRENT_DATE, 0)
      ON CONFLICT (department_id, date) DO NOTHING
    `, [department_id]);

    const counterRes = await client.query(`
      UPDATE queue_counters SET last_number = last_number + 1
      WHERE department_id=$1 AND date=CURRENT_DATE
      RETURNING last_number
    `, [department_id]);
    const num = counterRes.rows[0].last_number;
    const ticketCode = `${dept.prefix}-${String(num).padStart(3, '0')}`;

    const ticketRes = await client.query(`
      INSERT INTO tickets (department_id, ticket_number, ticket_code, status, client_token, phone)
      VALUES ($1,$2,$3,'waiting',$4,$5) RETURNING *
    `, [department_id, num, ticketCode, clientToken, phone || null]);
    const ticket = ticketRes.rows[0];

    await client.query('COMMIT');

    const position = await getPosition(pool, ticket.id, department_id);

    res.cookie('client_token', clientToken, {
      maxAge: 86400000, httpOnly: true, sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production'
    });

    // Emit socket event
    if (req.app.get('io')) {
      req.app.get('io').emit('queue_updated', {
        department_id,
        count: position,
      });
    }

    res.status(201).json({ ticket, position, existing: false });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

// GET /api/tickets/my — get current ticket by cookie token
router.get('/my', async (req, res) => {
  const clientToken = req.cookies?.client_token || req.query.token;
  if (!clientToken) return res.json({ ticket: null });

  try {
    const { rows } = await pool.query(`
      SELECT t.*, d.name as dept_name, d.window_number, d.prefix, d.avg_service_time
      FROM tickets t
      JOIN departments d ON d.id = t.department_id
      WHERE t.client_token = $1
        AND t.status IN ('waiting','called','serving')
        AND t.created_at::date = CURRENT_DATE
      ORDER BY t.created_at DESC LIMIT 1
    `, [clientToken]);

    if (!rows.length) return res.json({ ticket: null });
    const t = rows[0];
    const position = await getPosition(pool, t.id, t.department_id);
    const waitMinutes = position * t.avg_service_time;
    const currentServing = await getCurrentServing(pool, t.department_id);

    res.json({ ticket: t, position, waitMinutes, currentServing });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// GET /api/tickets/:id/status
router.get('/:id/status', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT t.*, d.name as dept_name, d.window_number, d.avg_service_time
      FROM tickets t JOIN departments d ON d.id = t.department_id
      WHERE t.id = $1
    `, [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Билет не найден' });
    const t = rows[0];
    const position = await getPosition(pool, t.id, t.department_id);
    const currentServing = await getCurrentServing(pool, t.department_id);
    res.json({ ticket: t, position, waitMinutes: position * t.avg_service_time, currentServing });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

async function getPosition(db, ticketId, departmentId) {
  const res = await db.query(`
    SELECT COUNT(*)+1 as pos FROM tickets
    WHERE department_id=$1 AND status='waiting'
      AND id < $2 AND created_at::date = CURRENT_DATE
  `, [departmentId, ticketId]);
  return parseInt(res.rows[0].pos);
}

async function getCurrentServing(db, departmentId) {
  const res = await db.query(`
    SELECT ticket_code FROM tickets
    WHERE department_id=$1 AND status IN ('called','serving')
      AND created_at::date = CURRENT_DATE
    ORDER BY called_at DESC LIMIT 1
  `, [departmentId]);
  return res.rows[0]?.ticket_code || null;
}


// POST /api/tickets/cancel — cancel own active ticket
router.post('/cancel', async (req, res) => {
  const clientToken = req.cookies?.client_token || req.body.token;
  if (!clientToken) return res.status(400).json({ error: 'Нет токена' });

  try {
    const { rows } = await pool.query(`
      UPDATE tickets SET status='skipped', done_at=NOW()
      WHERE client_token=$1
        AND status IN ('waiting','called','serving')
        AND created_at::date=CURRENT_DATE
      RETURNING id, department_id
    `, [clientToken]);

    if (!rows.length) return res.status(404).json({ error: 'Активный билет не найден' });

    // Emit queue update
    if (req.app.get('io')) {
      req.app.get('io').emit('queue_updated', { department_id: rows[0].department_id });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

module.exports = router;
