import { randomUUID } from 'crypto';
import {
  getSnapshot,
  buildLivePayload,
  getLatestReceivedAt,
  getConnectionStatus,
} from '../services/live.service.js';
import { hub } from '../sse/hub.js';

export const getLiveSnapshot = async (req, res) => {
  const alias = req.user.alias;
  try {
    const snap = await getSnapshot(alias);
    if (!snap) {
      return res.json({ status: 'OFFLINE', positions: [], account: null, guards: null });
    }
    // buildLivePayload sekarang async (baca positions_live dari DB)
    const payload = await buildLivePayload(snap);
    return res.json(payload);
  } catch (error) {
    console.error('[live/snapshot]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};

export const streamLive = async (req, res) => {
  const clientId = randomUUID();
  const alias    = req.user.alias;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  hub.add(clientId, res, alias);

  // Snapshot awal (posisi gabungan semua EA)
  try {
    const snap = await getSnapshot(alias);
    if (snap) {
      const payload = await buildLivePayload(snap);
      const spread  = { ...snap.payload, ...payload };
      res.write(`event: snapshot\ndata: ${JSON.stringify(spread)}\n\n`);
    } else {
      res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
    }
  } catch {
    res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
  }

  // Heartbeat tiap 20 detik
  const heartbeat = setInterval(async () => {
    try {
      res.write(': ping\n\n');
      const snap = await getSnapshot(alias);
      if (snap) {
        const payload = await buildLivePayload(snap);
        const spread  = { ...snap.payload, ...payload };
        res.write(`event: snapshot\ndata: ${JSON.stringify(spread)}\n\n`);
      } else {
        const status = getConnectionStatus(null);
        res.write(`event: status\ndata: ${JSON.stringify({ status, ts: new Date().toISOString() })}\n\n`);
      }
    } catch {
      // abaikan error heartbeat
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    hub.remove(clientId);
  });
};
