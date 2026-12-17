import {
  SnapshotSchema,
  TradesPayloadSchema,
  EquityPayloadSchema,
} from '../validations/ingest.validation.js';
import {
  saveSnapshot,
  saveTrades,
  saveEquityPoints,
} from '../services/ingest.service.js';

export const ingestSnapshot = async (req, res) => {
  const result = SnapshotSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ ok: false, error: result.error.flatten() });
  }

  try {
    const data = result.data;
    const outcome = await saveSnapshot(data);
    const serverTime = new Date().toISOString();

    if (outcome.ignored) {
      return res.json({ ok: true, ignored: true, server_time: serverTime });
    }
    return res.json({ ok: true, server_time: serverTime });
  } catch (error) {
    console.error('[ingest/snapshot]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};

export const ingestTrades = async (req, res) => {
  const result = TradesPayloadSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ ok: false, error: result.error.flatten() });
  }

  try {
    const { alias, trades } = result.data;
    const inserted = await saveTrades(alias, trades);
    return res.json({
      ok: true,
      server_time: new Date().toISOString(),
      count: inserted.length,
    });
  } catch (error) {
    console.error('[ingest/trades]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};

export const ingestEquity = async (req, res) => {
  const result = EquityPayloadSchema.safeParse(req.body);
  if (!result.success) {
    return res.status(400).json({ ok: false, error: result.error.flatten() });
  }

  try {
    const { alias, points } = result.data;
    const count = await saveEquityPoints(alias, points);
    return res.json({ ok: true, count });
  } catch (error) {
    console.error('[ingest/equity]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};
