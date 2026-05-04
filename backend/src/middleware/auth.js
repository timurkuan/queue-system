const jwt = require('jsonwebtoken');

function auth(requiredRole = null) {
  return (req, res, next) => {
    const token = req.headers.authorization?.replace('Bearer ', '') ||
                  req.cookies?.token;
    if (!token) return res.status(401).json({ error: 'Не авторизован' });

    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      req.user = payload;
      if (requiredRole && payload.role !== requiredRole && payload.role !== 'admin') {
        return res.status(403).json({ error: 'Нет прав доступа' });
      }
      next();
    } catch {
      return res.status(401).json({ error: 'Токен недействителен' });
    }
  };
}

module.exports = auth;
