import * as authService from '../services/auth.service.js';

export const register = async (req, res) => {
  try {
    const { brokerAccountNumber, password, name } = req.body;
    if (!brokerAccountNumber || !password) {
      return res.status(400).json({ ok: false, error: 'Nomor akun dan password wajib diisi.' });
    }
    if (String(brokerAccountNumber).trim().length < 4) {
      return res.status(400).json({ ok: false, error: 'Nomor akun minimal 4 karakter.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ ok: false, error: 'Password minimal 6 karakter.' });
    }
    const user = await authService.registerUser({
      brokerAccountNumber: String(brokerAccountNumber).trim(),
      password,
      name,
    });
    return res.status(201).json({ ok: true, user });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
};

export const login = async (req, res) => {
  try {
    const { brokerAccountNumber, password } = req.body;
    if (!brokerAccountNumber || !password) {
      return res.status(400).json({ ok: false, error: 'Nomor akun dan password wajib diisi.' });
    }
    const result = await authService.loginUser({
      brokerAccountNumber: String(brokerAccountNumber).trim(),
      password,
    });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
};

export const getMe = async (req, res) => {
  return res.json({
    ok: true,
    user: {
      id: req.user.id,
      brokerAccountNumber: req.user.brokerAccountNumber,
      alias: req.user.alias,
      name: req.user.name,
    },
  });
};
