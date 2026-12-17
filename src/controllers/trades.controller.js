import {
  listTradesByMonth,
  listAllTrades,
  getMonthlyStats,
} from '../services/trades.service.js';

export const getTradesList = async (req, res) => {
  const alias = req.query.alias || 'default';
  const year = parseInt(req.query.year);
  const month = parseInt(req.query.month);

  if (!year || !month || month < 1 || month > 12) {
    return res.status(400).json({ ok: false, error: 'year and month required (1–12)' });
  }

  try {
    const rows = await listTradesByMonth(alias, year, month);
    return res.json(rows);
  } catch (error) {
    console.error('[trades/list]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};

export const getTradesAll = async (req, res) => {
  const alias = req.query.alias || 'default';
  try {
    const rows = await listAllTrades(alias);
    return res.json(rows);
  } catch (error) {
    console.error('[trades/all]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};

export const getTradesMonthly = async (req, res) => {
  const alias = req.query.alias || 'default';
  const year = parseInt(req.query.year);
  const month = parseInt(req.query.month);

  if (!year || !month) {
    return res.status(400).json({ ok: false, error: 'year and month required' });
  }

  try {
    const stats = await getMonthlyStats(alias, year, month);
    return res.json(stats);
  } catch (error) {
    console.error('[trades/monthly]', error);
    return res.status(500).json({ ok: false, error: 'Internal server error' });
  }
};
