import { loginWithAccountNumber } from '../services/auth.service.js';

export const login = async (req, res) => {
  try {
    const { brokerAccountNumber } = req.body;

    if (!brokerAccountNumber || String(brokerAccountNumber).trim().length < 4) {
      return res.status(400).json({
        ok: false,
        error: 'Nomor akun broker wajib diisi (minimal 4 karakter).',
      });
    }

    const result = await loginWithAccountNumber(brokerAccountNumber);
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ ok: false, error: err.message });
  }
};

export const getMe = (req, res) => {
  return res.json({
    ok: true,
    user: {
      alias: req.user.alias,
      brokerAccountNumber: req.user.brokerAccountNumber,
    },
  });
};
