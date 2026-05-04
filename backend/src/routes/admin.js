const router = require('express').Router();
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const auth = require('../middleware/auth');

const adminOnly = auth('admin');

// GET /api/admin/queues — all queues real-time
router.get('/queues', adminOnly, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        d.id, d.name, d.name_kz, d.name_ru, d.name_en, d.prefix, d.window_number, d.is_active,
        json_agg(
          json_build_object(
            'id', t.id, 'ticket_code', t.ticket_code,
            'status', t.status, 'created_at', t.created_at
          ) ORDER BY t.created_at ASC
        ) FILTER (WHERE t.id IS NOT NULL) as tickets,
        COUNT(t.id) FILTER (WHERE t.status='waiting') as waiting_count,
        (SELECT ticket_code FROM tickets WHERE id=qc.current_serving_id) as current_serving
      FROM departments d
      LEFT JOIN tickets t ON t.department_id=d.id AND t.status IN ('waiting','called','serving')
        AND t.created_at::date=CURRENT_DATE
      LEFT JOIN queue_counters qc ON qc.department_id=d.id AND qc.date=CURRENT_DATE
      GROUP BY d.id, qc.current_serving_id
      ORDER BY d.sort_order, d.id
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// DELETE /api/admin/queues/:deptId — clear queue for department
router.delete('/queues/:deptId', adminOnly, async (req, res) => {
  try {
    await pool.query(`
      UPDATE tickets SET status='skipped', done_at=NOW()
      WHERE department_id=$1 AND status IN ('waiting','called','serving')
        AND created_at::date=CURRENT_DATE
    `, [req.params.deptId]);
    await pool.query(`
      UPDATE queue_counters SET current_serving_id=NULL
      WHERE department_id=$1 AND date=CURRENT_DATE
    `, [req.params.deptId]);
    if (req.app.get('io')) {
      req.app.get('io').emit('queue_updated', { department_id: parseInt(req.params.deptId), count: 0, current_serving: null });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// DELETE /api/admin/tickets/:id — remove a single ticket
router.delete('/tickets/:id', adminOnly, async (req, res) => {
  try {
    await pool.query("UPDATE tickets SET status='skipped', done_at=NOW() WHERE id=$1", [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// --- Staff management ---
router.get('/staff', adminOnly, async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT s.id, s.name, s.login, s.role, s.is_active, s.created_at,
        array_agg(sd.department_id) FILTER (WHERE sd.department_id IS NOT NULL) as dept_ids
      FROM staff s
      LEFT JOIN staff_departments sd ON sd.staff_id=s.id
      GROUP BY s.id ORDER BY s.id
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

router.post('/staff', adminOnly, async (req, res) => {
  const { name, login, password, role, dept_ids } = req.body;
  if (!name || !login || !password)
    return res.status(400).json({ error: 'Заполните все обязательные поля' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await client.query(`
      INSERT INTO staff (name, login, password_hash, role)
      VALUES ($1,$2,$3,$4) RETURNING id, name, login, role, is_active
    `, [name, login, hash, role || 'staff']);
    const sid = rows[0].id;
    if (dept_ids?.length) {
      for (const did of dept_ids) {
        await client.query('INSERT INTO staff_departments VALUES ($1,$2) ON CONFLICT DO NOTHING', [sid, did]);
      }
    }
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') return res.status(400).json({ error: 'Логин уже занят' });
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

router.put('/staff/:id', adminOnly, async (req, res) => {
  const { name, password, role, is_active, dept_ids } = req.body;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (name || role !== undefined || is_active !== undefined) {
      let q = 'UPDATE staff SET ';
      const vals = [];
      if (name) { vals.push(name); q += `name=$${vals.length},`; }
      if (role) { vals.push(role); q += `role=$${vals.length},`; }
      if (is_active !== undefined) { vals.push(is_active); q += `is_active=$${vals.length},`; }
      if (password) {
        const h = await bcrypt.hash(password, 10);
        vals.push(h); q += `password_hash=$${vals.length},`;
      }
      q = q.slice(0, -1);
      vals.push(req.params.id);
      q += ` WHERE id=$${vals.length}`;
      await client.query(q, vals);
    }
    if (dept_ids !== undefined) {
      await client.query('DELETE FROM staff_departments WHERE staff_id=$1', [req.params.id]);
      for (const did of dept_ids) {
        await client.query('INSERT INTO staff_departments VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.id, did]);
      }
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

router.delete('/staff/:id', adminOnly, async (req, res) => {
  try {
    await pool.query('UPDATE staff SET is_active=false WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// --- Settings ---
router.get('/settings', adminOnly, async (req, res) => {
  try {
    const { rows } = await pool.query('SELECT key, value FROM settings ORDER BY key');
    const obj = {};
    rows.forEach(r => { obj[r.key] = r.value; });
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

router.put('/settings', adminOnly, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const [key, value] of Object.entries(req.body)) {
      await client.query(`
        INSERT INTO settings (key, value, updated_at) VALUES ($1,$2,NOW())
        ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=NOW()
      `, [key, String(value)]);
    }
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: 'Ошибка сервера' });
  } finally {
    client.release();
  }
});

// --- Analytics ---
router.get('/analytics', adminOnly, async (req, res) => {
  const date = req.query.date || 'today';
  const dateFilter = date === 'today' ? 'CURRENT_DATE' : `'${date}'::date`;
  try {
    const summary = await pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE status='done') as served,
        COUNT(*) FILTER (WHERE status='skipped') as skipped,
        COUNT(*) FILTER (WHERE status='waiting') as waiting,
        AVG(EXTRACT(EPOCH FROM (done_at - created_at))/60) FILTER (WHERE status='done') as avg_wait_minutes
      FROM tickets WHERE created_at::date = ${dateFilter}
    `);

    const byDept = await pool.query(`
      SELECT d.id, d.name, d.name_kz, d.name_ru, d.name_en, d.prefix,
        COUNT(t.id) FILTER (WHERE t.status='done') as served,
        COUNT(t.id) FILTER (WHERE t.status='waiting') as waiting,
        AVG(EXTRACT(EPOCH FROM (t.done_at - t.created_at))/60) FILTER (WHERE t.status='done') as avg_minutes
      FROM departments d
      LEFT JOIN tickets t ON t.department_id=d.id AND t.created_at::date=${dateFilter}
      GROUP BY d.id ORDER BY d.sort_order, d.id
    `);

    const hourly = await pool.query(`
      SELECT EXTRACT(HOUR FROM created_at) as hour, COUNT(*) as count
      FROM tickets WHERE created_at::date=${dateFilter}
      GROUP BY hour ORDER BY hour
    `);

    res.json({
      summary: summary.rows[0],
      by_department: byDept.rows,
      hourly: hourly.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

module.exports = router;
