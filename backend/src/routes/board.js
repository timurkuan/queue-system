const router = require('express').Router();
const pool = require('../db/pool');

router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        d.id, d.name, d.name_kz, d.name_ru, d.name_en,
        d.prefix, d.window_number,
        (SELECT ticket_code FROM tickets WHERE id=qc.current_serving_id) as current_serving,
        COUNT(t.id) FILTER (WHERE t.status='waiting') as queue_count
      FROM departments d
      LEFT JOIN queue_counters qc ON qc.department_id=d.id AND qc.date=CURRENT_DATE
      LEFT JOIN tickets t ON t.department_id=d.id AND t.status='waiting' AND t.created_at::date=CURRENT_DATE
      WHERE d.is_active=true
      GROUP BY d.id, qc.current_serving_id
      ORDER BY d.sort_order, d.id
    `);

    const recent = await pool.query(`
      SELECT t.ticket_code,
        d.name as dept_name, d.name_kz as dept_name_kz,
        d.name_ru as dept_name_ru, d.name_en as dept_name_en,
        d.window_number, t.called_at
      FROM tickets t JOIN departments d ON d.id=t.department_id
      WHERE t.status IN ('called','done') AND t.called_at IS NOT NULL AND t.called_at::date=CURRENT_DATE
      ORDER BY t.called_at DESC LIMIT 10
    `);

    res.json({ departments: rows, recent_calls: recent.rows });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

module.exports = router;
