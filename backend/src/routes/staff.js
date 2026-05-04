const router = require('express').Router();
const pool = require('../db/pool');
const auth = require('../middleware/auth');

// GET /api/staff/queue/:deptId — view queue for a department
router.get('/queue/:deptId', auth('staff'), async (req, res) => {
  const { deptId } = req.params;
  try {
    const { rows } = await pool.query(`
      SELECT t.*, d.name as dept_name, d.prefix, d.window_number
      FROM tickets t
      JOIN departments d ON d.id = t.department_id
      WHERE t.department_id = $1
        AND t.status IN ('waiting','called','serving')
        AND t.created_at::date = CURRENT_DATE
      ORDER BY t.created_at ASC
    `, [deptId]);

    const current = rows.find(r => r.status === 'called' || r.status === 'serving') || null;
    const waiting = rows.filter(r => r.status === 'waiting');

    res.json({ current, waiting, total: rows.length });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// POST /api/staff/call-next — call next ticket
router.post('/call-next', auth('staff'), async (req, res) => {
  const { department_id } = req.body;
  if (!department_id) return res.status(400).json({ error: 'Не указано направление' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Mark current serving as done
    await client.query(`
      UPDATE tickets SET status='done', done_at=NOW()
      WHERE department_id=$1 AND status IN ('called','serving')
        AND created_at::date=CURRENT_DATE
    `, [department_id]);

    // Get next waiting ticket
    const next = await client.query(`
      SELECT * FROM tickets
      WHERE department_id=$1 AND status='waiting' AND created_at::date=CURRENT_DATE
      ORDER BY created_at ASC LIMIT 1
    `, [department_id]);

    if (!next.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Очередь пуста' });
    }

    const ticket = next.rows[0];
    await client.query(`
      UPDATE tickets SET status='called', called_at=NOW(), staff_id=$1 WHERE id=$2
    `, [req.user.id, ticket.id]);

    await client.query(`
      UPDATE queue_counters SET current_serving_id=$1
      WHERE department_id=$2 AND date=CURRENT_DATE
    `, [ticket.id, department_id]);

    await client.query('COMMIT');

    // Get department info
    const deptRes = await pool.query('SELECT id, name, name_kz, name_ru, name_en, window_number FROM departments WHERE id=$1', [department_id]);
    const dept = deptRes.rows[0];

    // Emit socket events
    const io = req.app.get('io');
    if (io) {
      const remainingRes = await pool.query(
        "SELECT COUNT(*) FROM tickets WHERE department_id=$1 AND status='waiting' AND created_at::date=CURRENT_DATE",
        [department_id]
      );
      io.emit('ticket_called', {
        ticket_code: ticket.ticket_code,
        department_id,
        dept_name: dept?.name,
        window_number: dept?.window_number,
        remaining: parseInt(remainingRes.rows[0].count),
      });
      io.emit('queue_updated', {
        department_id,
        count: parseInt(remainingRes.rows[0].count),
        current_serving: ticket.ticket_code,
      });
    }

    res.json({ ticket, ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

// POST /api/staff/skip — skip current, mark as skipped
router.post('/skip', auth('staff'), async (req, res) => {
  const { department_id } = req.body;
  try {
    await pool.query(`
      UPDATE tickets SET status='skipped', done_at=NOW()
      WHERE department_id=$1 AND status IN ('called','serving') AND created_at::date=CURRENT_DATE
    `, [department_id]);

    const io = req.app.get('io');
    if (io) io.emit('queue_updated', { department_id });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// POST /api/staff/repeat — repeat call for current ticket
router.post('/repeat', auth('staff'), async (req, res) => {
  const { department_id } = req.body;
  try {
    const { rows } = await pool.query(`
      SELECT t.*, d.window_number, d.name as dept_name
      FROM tickets t JOIN departments d ON d.id=t.department_id
      WHERE t.department_id=$1 AND t.status IN ('called','serving') AND t.created_at::date=CURRENT_DATE
      ORDER BY t.called_at DESC LIMIT 1
    `, [department_id]);

    if (!rows.length) return res.status(404).json({ error: 'Нет активного вызова' });
    const ticket = rows[0];

    const io = req.app.get('io');
    if (io) {
      io.emit('ticket_called', {
        ticket_code: ticket.ticket_code,
        department_id,
        dept_name: ticket.dept_name,
        window_number: ticket.window_number,
        repeat: true,
      });
    }
    res.json({ ticket, ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// POST /api/staff/done — mark current as served (without calling next)
router.post('/done', auth('staff'), async (req, res) => {
  const { department_id } = req.body;
  try {
    await pool.query(`
      UPDATE tickets SET status='done', done_at=NOW(), served_at=NOW()
      WHERE department_id=$1 AND status IN ('called','serving') AND created_at::date=CURRENT_DATE
    `, [department_id]);

    const io = req.app.get('io');
    if (io) io.emit('queue_updated', { department_id, current_serving: null });

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

module.exports = router;
