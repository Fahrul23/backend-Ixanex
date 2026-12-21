import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';

const JWT_SECRET  = process.env.JWT_SECRET  || 'change-this-secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '30d';

/**
 * Login hanya dengan nomor akun broker.
 * Validasi: alias harus punya data snapshot atau trades di DB.
 * Kalau belum ada data sama sekali, tolak dengan pesan informatif.
 */
export const loginWithAccountNumber = async (brokerAccountNumber) => {
  const alias = String(brokerAccountNumber).trim();

  // Cek apakah ada data snapshot atau trades untuk alias ini
  const [snapshot, tradeCount] = await Promise.all([
    prisma.snapshotLatest.findUnique({ where: { alias }, select: { alias: true } }),
    prisma.trade.count({ where: { alias } }),
  ]);

  if (!snapshot && tradeCount === 0) {
    const err = new Error(
      'Nomor akun tidak ditemukan. Pastikan EA sudah berjalan dan mengirim data ke backend.'
    );
    err.statusCode = 404;
    throw err;
  }

  const token = jwt.sign(
    { alias, brokerAccountNumber: alias },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );

  return { token, alias };
};
