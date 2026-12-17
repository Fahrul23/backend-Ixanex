import { Router, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import { queryOne } from '../db/database';
import { hub } from '../sse/hub';

export const liveRouter = Router();

const STALE_THRESHOLD   = 15;   // detik
const OFFLINE_THRESHOLD = 60;   // detik

function getConnectionStatus(receivedAt: string | undefined): 'LIVE' | 'STALE' | 'OFFLINE' {
  if (!receivedAt) return 'OFFLINE';
  const age = (Date.now() - new Date(receivedAt).getTime()) / 1000;
  if (age <= STALE_THRESHOLD)  return 'LIVE';
  if (age <= OFFLINE_THRESHOLD) return 'STALE';
  return 'OFFLINE';
}

// ── GET /api/live/snapshot ────────────────────────────────────────────────────

liveRouter.get('/snapshot', async (req: Request, res: Response) => {
  const alias = (req.query.alias as string) || 'default';
  try {
    const snap = await queryOne<{ payload: Record<string, unknown>; received_at: string }>(
      'SELECT payload, received_at FROM snapshots_latest WHERE alias = $1',
      [alias]
    );

    if (!snap) {
      res.json({ status: 'OFFLINE', positions: [], account: null, guards: null });
      return;
    }

    const status    = getConnectionStatus(snap.received_at);
    const positions = status === 'OFFLINE' ? [] : (snap.payload as Record<string, unknown[]>).positions ?? [];

    res.json({
      status,
      received_at: snap.received_at,
      account:   snap.payload.account,
      guards:    snap.payload.guards,
      market:    snap.payload.market,
      positions,
    });
  } catch (err) {
    console.error('[live/snapshot]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── GET /api/live/stream  (SSE) ───────────────────────────────────────────────

liveRouter.get('/stream', async (req: Request, res: Response) => {
  const clientId = randomUUID();

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  hub.add(clientId, res);

  // Kirim snapshot awal ke client baru
  try {
    const snap = await queryOne<{ payload: Record<string, unknown>; received_at: string }>(
      'SELECT payload, received_at FROM snapshots_latest LIMIT 1'
    );

    if (snap) {
      const status = getConnectionStatus(snap.received_at);
      const positions = status === 'OFFLINE' ? [] : (snap.payload as Record<string, unknown[]>).positions ?? [];
      res.write(`event: snapshot\ndata: ${JSON.stringify({
        ...snap.payload, positions, status, received_at: snap.received_at,
      })}\n\n`);
    } else {
      res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
    }
  } catch {
    res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
  }

  // Heartbeat tiap 10 detik
  const heartbeat = setInterval(async () => {
    try {
      const latestSnap = await queryOne<{ received_at: string }>(
        'SELECT received_at FROM snapshots_latest LIMIT 1'
      );
      const status = getConnectionStatus(latestSnap?.received_at);
      res.write(`event: status\ndata: ${JSON.stringify({ status, ts: new Date().toISOString() })}\n\n`);
    } catch {
      // ignore heartbeat errors
    }
  }, 10_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    hub.remove(clientId);
  });
});
