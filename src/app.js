import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';

import errorHandler from './middleware/errorHandler.js';
import authRoutes from './routes/auth.routes.js';
import ingestRoutes from './routes/ingest.routes.js';
import liveRoutes from './routes/live.routes.js';
import tradesRoutes from './routes/trades.routes.js';

const app = express();

// ── Middleware dasar ──────────────────────────────────────────────────────────
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:5174',
  credentials: true,
}));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(morgan('dev'));
app.use(express.json({ limit: '1mb' }));

// ── Rate limit khusus ingest EA ──────────────────────────────────────────────
const ingestLimiter = rateLimit({
  windowMs: 60_000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, error: 'Too many requests' },
});

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/healthz', (_req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/ingest', ingestLimiter, ingestRoutes);
app.use('/api/live', liveRoutes);
app.use('/api/trades', tradesRoutes);

app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: `Route ${req.originalUrl} tidak ditemukan.`,
  });
});

app.use(errorHandler);

export default app;
