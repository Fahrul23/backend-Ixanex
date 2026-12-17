import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { queryOne, execute } from '../db/database';

export async function apiKeyAuth(req: Request, res: Response, next: NextFunction) {
  const key = req.headers['x-api-key'];
  if (!key || typeof key !== 'string') {
    res.status(401).json({ ok: false, error: 'Missing X-API-Key header' });
    return;
  }

  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const row = await queryOne(
    'SELECT id FROM api_keys WHERE key_hash = $1 AND revoked = FALSE',
    [hash]
  );

  if (!row) {
    res.status(401).json({ ok: false, error: 'Invalid or revoked API key' });
    return;
  }

  next();
}

export async function seedDevApiKey(): Promise<void> {
  const DEV_KEY = process.env.EA_API_KEY ?? 'dev-ea-key-change-in-production';
  const hash = crypto.createHash('sha256').update(DEV_KEY).digest('hex');

  const exists = await queryOne(
    'SELECT id FROM api_keys WHERE key_hash = $1',
    [hash]
  );

  if (!exists) {
    await execute(
      "INSERT INTO api_keys (label, key_hash) VALUES ($1, $2)",
      ['dev-default', hash]
    );
    console.log(`[Auth] Dev API key seeded. Set header: X-API-Key: ${DEV_KEY}`);
  }
}
