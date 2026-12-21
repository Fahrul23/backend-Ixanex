import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import prisma from '../config/prisma.js';

const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret';
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN || '30d';

export const registerUser = async ({ brokerAccountNumber, password, name }) => {
  const existing = await prisma.user.findUnique({
    where: { brokerAccountNumber },
  });
  if (existing) {
    const err = new Error('Nomor akun broker sudah terdaftar.');
    err.statusCode = 409;
    throw err;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { brokerAccountNumber, passwordHash, name: name || null },
  });
  return { id: user.id, brokerAccountNumber: user.brokerAccountNumber, name: user.name };
};

export const loginUser = async ({ brokerAccountNumber, password }) => {
  const genericErr = new Error('Nomor akun atau password salah.');
  genericErr.statusCode = 401;

  const user = await prisma.user.findUnique({ where: { brokerAccountNumber } });
  if (!user) throw genericErr;

  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) throw genericErr;

  const token = jwt.sign(
    {
      id: user.id,
      brokerAccountNumber: user.brokerAccountNumber,
      alias: user.brokerAccountNumber, // alias = nomor akun broker
      name: user.name,
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES }
  );

  return {
    token,
    user: { id: user.id, brokerAccountNumber: user.brokerAccountNumber, name: user.name },
    alias: user.brokerAccountNumber,
  };
};
