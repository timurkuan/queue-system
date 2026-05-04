const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');
const auth = require('../middleware/auth');

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { login, password } = req.body;
  if (!login || !password)
    return res.status(400).json({ error: 'Введите логин и пароль' });

  try {
    const { rows } = await pool.query(
      `SELECT s.*, array_agg(sd.department_id) FILTER (WHERE sd.department_id IS NOT NULL) as dept_ids
       FROM staff s
       LEFT JOIN staff_departments sd ON sd.staff_id = s.id
       WHERE s.login = $1 AND s.is_active = true
       GROUP BY s.id`,
      [login]
    );
    const user = rows[0];
    if (!user) return res.status(401).json({ error: 'Неверный логин или пароль' });

    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Неверный логин или пароль' });

    const token = jwt.sign(
      { id: user.id, login: user.login, name: user.name, role: user.role, deptIds: user.dept_ids || [] },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    res.cookie('token', token, {
      httpOnly: true, sameSite: 'lax',
      maxAge: 8 * 60 * 60 * 1000,
      secure: process.env.NODE_ENV === 'production'
    });

    res.json({
      token,
      user: { id: user.id, name: user.name, login: user.login, role: user.role, deptIds: user.dept_ids || [] }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  res.clearCookie('token');
  res.json({ ok: true });
});

// GET /api/auth/me
router.get('/me', auth(), (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
