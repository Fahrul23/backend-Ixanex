import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';

import { initDb }        from './db/database';
import { ingestRouter }  from './routes/ingest';
import { liveRouter }    from './routes/live';
import { tradesRouter }  from './routes/trades';
import { seedDevApiKey } from './middleware/apiKeyAuth';

const PORT = Number(process.env.PORT ?? 3011);

async function main() {
  // ── Database ──────────────────────────────────────────────────────────────
  await initDb();
  await seedDevApiKey();

  // ── Express ───────────────────────────────────────────────────────────────
  const app = express();

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:5174',
    credentials: true,
  }));
  app.use(express.json({ limit: '1mb' }));

  const ingestLimiter = rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Too many requests' },
  });

  // ── Routes ────────────────────────────────────────────────────────────────
  app.use('/api/ingest', ingestLimiter, ingestRouter);
  app.use('/api/live',   liveRouter);
  app.use('/api/trades', tradesRouter);

  app.get('/healthz', (_req, res) => {
    res.json({ ok: true, ts: new Date().toISOString() });
  });

  app.listen(PORT, () => {
    console.log(`\n🚀 PTrack Server  →  http://localhost:${PORT}`);
    console.log(`   Health  →  http://localhost:${PORT}/healthz`);
    console.log(`   SSE     →  http://localhost:${PORT}/api/live/stream`);
    console.log(`   Trades  →  http://localhost:${PORT}/api/trades/all\n`);
  });
}

main().catch(err => {
  console.error('[FATAL] Server failed to start:', err);
  process.exit(1);
});
