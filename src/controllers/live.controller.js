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

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  hub.add(clientId, res);

  // Snapshot awal untuk client baru
  try {
    const snap = await getSnapshot(req.query.alias || 'default');
    if (snap) {
      const payload = buildLivePayload(snap);
      const { status, received_at, account, guards, market, positions } = payload;
      const spread = { ...snap.payload, positions, status, received_at };
      res.write(`event: snapshot\ndata: ${JSON.stringify(spread)}\n\n`);
    } else {
      res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
    }
  } catch {
    res.write(`event: status\ndata: ${JSON.stringify({ status: 'OFFLINE' })}\n\n`);
  }

  // Heartbeat tiap 10 detik
  const heartbeat = setInterval(async () => {
    try {
      const receivedAt = await getLatestReceivedAt();
      const status = getConnectionStatus(receivedAt);
      res.write(`event: status\ndata: ${JSON.stringify({ status, ts: new Date().toISOString() })}\n\n`);
    } catch {
      // abaikan error heartbeat
    }
  }, 10_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    hub.remove(clientId);
  });
};
