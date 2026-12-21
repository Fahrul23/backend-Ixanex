import { randomUUID } from 'crypto';
import {
  getSnapshot,
  buildLivePayload,
  getLatestReceivedAt,
  getConnectionStatus,
} from '../services/live.service.js';
import { hub } from '../sse/hub.js';

export const getLiveSnapshot = async (req, res) => {
  const alias = req.query.alias || 'default';
  try {
    const snap = await getSnapshot(alias);
    if (!snap) {
      return res.json({ status: 'OFFLINE', positions: [], account: null, guards: null });
    }
    return res.json(buildLivePayload(snap));
  } catch (error) {
    console.error('[live/snapshot]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};

export const streamLive = async (req, res) => {
  const clientId = randomUUID();
  const alias    = req.query.alias || 'default';

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');  // matikan buffering Nginx/Railway
  res.flushHeaders();

  hub.add(clientId, res, alias);

  // ── Kirim snapshot awal segera setelah client konek ──────────────
  try {
    const snap = await getSnapshot(alias);
    if (snap) {
      const payload  = buildLivePayload(snap);
      const spread   = { ...snap.payload, ...payload };
      res.write(`event: snapshot\ndata: ${JSON.stringify(spread)}\n\n`);
    } else {
      res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
    }
  } catch {
    res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
  }

  // ── Heartbeat setiap 20 detik ─────────────────────────────────────
  // Kirim dua hal:
  // 1. SSE comment ": ping" — mencegah Railway/proxy memutus koneksi idle
  // 2. Event "status" dengan snapshot terbaru untuk alias ini
  const heartbeat = setInterval(async () => {
    try {
      // 1. Comment SSE — tidak diproses browser tapi mencegah inactivity timeout
      res.write(': ping\n\n');

      // 2. Kirim snapshot terbaru alias ini supaya frontend selalu update
      const snap = await getSnapshot(alias);
      if (snap) {
        const payload = buildLivePayload(snap);
        const spread  = { ...snap.payload, ...payload };
        res.write(`event: snapshot\ndata: ${JSON.stringify(spread)}\n\n`);
      } else {
        const status = getConnectionStatus(null);
        res.write(`event: status\ndata: ${JSON.stringify({ status, ts: new Date().toISOString() })}\n\n`);
      }
    } catch {
      // abaikan error heartbeat — jangan putuskan koneksi
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    hub.remove(clientId);
  });
};
