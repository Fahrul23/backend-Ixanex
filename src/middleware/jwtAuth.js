import jwt from 'jsonwebtoken';

export const jwtAuth = (req, res, next) => {
  try {
    const auth = req.headers.authorization;
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(401).json({ ok: false, error: 'Token tidak ditemukan.' });
    }
    const token = auth.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change-this-secret');
    req.user = decoded; // { id, brokerAccountNumber, alias }
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ ok: false, error: 'Token kadaluarsa. Silakan login ulang.' });
    }
    return res.status(401).json({ ok: false, error: 'Token tidak valid.' });
  }
};
