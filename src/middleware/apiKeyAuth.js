import crypto from 'crypto';
import prisma from '../config/prisma.js';

/**
 * Middleware apiKeyAuth
 * - Baca header X-API-Key (dikirim EA)
 * - Bandingkan sha256(key) dengan tabel api_keys
 * - Tolak bila tidak ada / dicabut
 */
export const apiKeyAuth = async (req, res, next) => {
  try {
    const key = req.headers['x-api-key'];
    if (!key || typeof key !== 'string') {
      return res.status(401).json({ ok: false, error: 'Missing X-API-Key header' });
    }

    const hash = crypto.createHash('sha256').update(key).digest('hex');
    const row = await prisma.apiKey.findFirst({
      where: { keyHash: hash, revoked: false },
      select: { id: true },
    });

    if (!row) {
      return res.status(401).json({ ok: false, error: 'Invalid or revoked API key' });
    }

    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Seed API key dev dari env EA_API_KEY (idempotent).
 */
export const seedDevApiKey = async () => {
  const devKey = process.env.EA_API_KEY || 'dev-ea-key-change-in-production';
  const hash = crypto.createHash('sha256').update(devKey).digest('hex');

  const exists = await prisma.apiKey.findUnique({ where: { keyHash: hash } });
  if (!exists) {
    await prisma.apiKey.create({ data: { label: 'dev-default', keyHash: hash } });
    console.log(`[Auth] Dev API key seeded. Set header: X-API-Key: ${devKey}`);
  }
};
