const router = require('express').Router();
const pool = require('../db/pool');
const auth = require('../middleware/auth');

// GET /api/departments — public, active departments with queue info
router.get('/', async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT d.*,
        COUNT(t.id) FILTER (WHERE t.status = 'waiting' AND t.created_at::date = CURRENT_DATE) AS queue_count,
        qc.current_serving_id,
        (SELECT ticket_code FROM tickets WHERE id = qc.current_serving_id) AS current_serving
      FROM departments d
      LEFT JOIN tickets t ON t.department_id = d.id
      LEFT JOIN queue_counters qc ON qc.department_id = d.id AND qc.date = CURRENT_DATE
      WHERE d.is_active = true
      GROUP BY d.id, qc.current_serving_id
      ORDER BY d.sort_order, d.id
    `);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// GET /api/departments/all — admin, all including inactive
router.get('/all', auth('admin'), async (req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT d.*,
        COUNT(t.id) FILTER (WHERE t.status = 'waiting' AND t.created_at::date = CURRENT_DATE) AS queue_count
      FROM departments d
      LEFT JOIN tickets t ON t.department_id = d.id
      GROUP BY d.id ORDER BY d.sort_order, d.id
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// POST /api/departments — admin create
router.post('/', auth('admin'), async (req, res) => {
  const { name, name_kz, name_ru, name_en,
          description, description_kz, description_ru, description_en,
          prefix, window_number, avg_service_time, is_active } = req.body;

  if (!prefix) return res.status(400).json({ error: 'Префикс обязателен' });
  // name fallback: use any available name
  const finalName = name || name_ru || name_kz || name_en || '';
  if (!finalName) return res.status(400).json({ error: 'Укажите хотя бы одно название' });

  try {
    const { rows } = await pool.query(`
      INSERT INTO departments
        (name, name_kz, name_ru, name_en,
         description, description_kz, description_ru, description_en,
         prefix, window_number, avg_service_time, is_active)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *
    `, [finalName,
        name_kz || finalName, name_ru || finalName, name_en || finalName,
        description || '', description_kz || '', description_ru || '', description_en || '',
        prefix.toUpperCase(), window_number || 1, avg_service_time || 10, is_active !== false]);
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Префикс уже используется' });
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// PUT /api/departments/:id — admin update
router.put('/:id', auth('admin'), async (req, res) => {
  const fields = ['name','name_kz','name_ru','name_en',
                  'description','description_kz','description_ru','description_en',
                  'prefix','window_number','avg_service_time','is_active'];
  const updates = [];
  const vals = [];
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      vals.push(f === 'prefix' ? req.body[f].toUpperCase() : req.body[f]);
      updates.push(`${f} = $${vals.length}`);
    }
  }
  if (!updates.length) return res.status(400).json({ error: 'Нет данных для обновления' });
  vals.push(req.params.id);
  try {
    const { rows } = await pool.query(
      `UPDATE departments SET ${updates.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals
    );
    if (!rows.length) return res.status(404).json({ error: 'Направление не найдено' });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// DELETE /api/departments/:id — admin delete
router.delete('/:id', auth('admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM departments WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

module.exports = router;
