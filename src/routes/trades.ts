/**
 * GET /api/trades/list   — trade per bulan (year + month query params)
 * GET /api/trades/all    — semua trade (digunakan Analytics & Journal)
 * GET /api/trades/monthly — statistik bulanan agregasi
 */

import { Router, Request, Response } from 'express';
import { query, queryOne } from '../db/database';

export const tradesRouter = Router();

// ── GET /api/trades/list ──────────────────────────────────────────────────────

tradesRouter.get('/list', async (req: Request, res: Response) => {
  const alias = (req.query.alias as string) || 'default';
  const year  = parseInt(req.query.year  as string);
  const month = parseInt(req.query.month as string);

  if (!year || !month || month < 1 || month > 12) {
    res.status(400).json({ ok: false, error: 'year and month required (1–12)' });
    return;
  }

  try {
    const rows = await query<Record<string, unknown>>(`
      SELECT
        position_id   AS id,
        position_id   AS ticket,
        symbol,
        type,
        lot,
        open_time     AS open_time,
        close_time    AS close_time,
        open_price,
        close_price,
        profit,
        commission,
        swap,
        pips,
        risk_pct,
        r_multiple,
        session,
        comment       AS note,
        NULL          AS setup,
        NULL          AS tags
      FROM trades
      WHERE alias = $1
        AND EXTRACT(YEAR  FROM close_time) = $2
        AND EXTRACT(MONTH FROM close_time) = $3
      ORDER BY close_time DESC
    `, [alias, year, month]);

    res.json(rows.map(normalizeTradeRow));
  } catch (err) {
    console.error('[trades/list]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── GET /api/trades/all ───────────────────────────────────────────────────────

tradesRouter.get('/all', async (req: Request, res: Response) => {
  const alias = (req.query.alias as string) || 'default';

  try {
    const rows = await query<Record<string, unknown>>(`
      SELECT
        position_id   AS id,
        position_id   AS ticket,
        symbol,
        type,
        lot,
        open_time,
        close_time,
        open_price,
        close_price,
        profit,
        commission,
        swap,
        pips,
        risk_pct,
        r_multiple,
        session,
        comment AS note,
        NULL    AS setup,
        NULL    AS tags
      FROM trades
      WHERE alias = $1
      ORDER BY close_time DESC
      LIMIT 5000
    `, [alias]);

    res.json(rows.map(normalizeTradeRow));
  } catch (err) {
    console.error('[trades/all]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── GET /api/trades/monthly ───────────────────────────────────────────────────

tradesRouter.get('/monthly', async (req: Request, res: Response) => {
  const alias = (req.query.alias as string) || 'default';
  const year  = parseInt(req.query.year  as string);
  const month = parseInt(req.query.month as string);

  if (!year || !month) {
    res.status(400).json({ ok: false, error: 'year and month required' });
    return;
  }

  try {
    const agg = await queryOne<Record<string, unknown>>(`
      SELECT
        COUNT(*)                                                   AS total,
        COUNT(*) FILTER (WHERE profit > 0)                        AS wins,
        COUNT(*) FILTER (WHERE profit < 0)                        AS losses,
        COUNT(*) FILTER (WHERE profit = 0)                        AS breakeven,
        COALESCE(SUM(profit), 0)                                   AS net_pnl,
        AVG(profit) FILTER (WHERE profit > 0)                     AS avg_win,
        AVG(profit) FILTER (WHERE profit < 0)                     AS avg_loss,
        SUM(profit) FILTER (WHERE profit > 0)                     AS gross_win,
        ABS(SUM(profit) FILTER (WHERE profit < 0))                AS gross_loss,
        AVG(r_multiple) FILTER (WHERE r_multiple IS NOT NULL)     AS avg_r,
        COALESCE(SUM(commission), 0)                               AS total_commission,
        COALESCE(SUM(swap), 0)                                     AS total_swap,
        COALESCE(SUM(lot), 0)                                      AS total_volume
      FROM trades
      WHERE alias = $1
        AND EXTRACT(YEAR  FROM close_time) = $2
        AND EXTRACT(MONTH FROM close_time) = $3
    `, [alias, year, month]);

    // Daily stats
    const daily = await query<Record<string, unknown>>(`
      SELECT
        DATE(close_time)                               AS date,
        COUNT(*)                                       AS trades,
        COUNT(*) FILTER (WHERE profit > 0)             AS wins,
        COUNT(*) FILTER (WHERE profit < 0)             AS losses,
        COALESCE(SUM(profit), 0)                       AS net_pnl,
        COALESCE(SUM(lot), 0)                          AS volume
      FROM trades
      WHERE alias = $1
        AND EXTRACT(YEAR  FROM close_time) = $2
        AND EXTRACT(MONTH FROM close_time) = $3
      GROUP BY DATE(close_time)
      ORDER BY date
    `, [alias, year, month]);

    if (!agg || Number(agg.total) === 0) {
      res.json(buildEmptyMonthly(year, month));
      return;
    }

    const total    = Number(agg.total);
    const wins     = Number(agg.wins);
    const grossWin = Number(agg.gross_win ?? 0);
    const grossLoss= Number(agg.gross_loss ?? 0);
    const pf       = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? null : null);
    const wr       = total > 0 ? wins / total : null;
    const avgWin   = agg.avg_win  ? Number(agg.avg_win)  : null;
    const avgLoss  = agg.avg_loss ? Number(agg.avg_loss) : null;
    const exp      = avgWin !== null && avgLoss !== null && wr !== null
      ? wr * avgWin + (1 - wr) * avgLoss : null;

    res.json({
      year, month,
      trades:       total,
      wins,
      losses:       Number(agg.losses),
      breakeven:    Number(agg.breakeven),
      netPnl:       Number(agg.net_pnl),
      winRate:      wr,
      profitFactor: pf,
      expectancy:   exp,
      avgWin,
      avgLoss,
      avgR:         agg.avg_r ? Number(agg.avg_r) : null,
      returnTwr:    null,
      maxDrawdown:  null,
      payoffRatio:  avgWin !== null && avgLoss !== null && avgLoss !== 0
        ? Math.abs(avgWin / avgLoss) : null,
      balance:      0,
      equity:       0,
      deposit:      0,
      withdrawal:   0,
      commission:   Number(agg.total_commission),
      swap:         Number(agg.total_swap),
      sharpeRatio:  null,
      sortinoRatio: null,
      dailyStats:   daily.map(d => ({
        date:   String(d.date).slice(0, 10),
        trades: Number(d.trades),
        wins:   Number(d.wins),
        losses: Number(d.losses),
        netPnl: Number(d.net_pnl),
        volume: Number(d.volume),
      })),
    });
  } catch (err) {
    console.error('[trades/monthly]', err);
    res.status(500).json({ ok: false, error: 'Internal server error' });
  }
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function normalizeTradeRow(row: Record<string, unknown>) {
  return {
    id:          Number(row.id),
    ticket:      Number(row.ticket),
    symbol:      String(row.symbol ?? 'XAUUSDc'),
    type:        row.type as 'BUY' | 'SELL',
    lot:         Number(row.lot),
    open_time:   String(row.open_time),
    close_time:  String(row.close_time),
    open_price:  Number(row.open_price),
    close_price: Number(row.close_price),
    profit:      Number(row.profit),
    commission:  Number(row.commission ?? 0),
    swap:        Number(row.swap ?? 0),
    pips:        row.pips != null ? Number(row.pips) : 0,
    risk_pct:    row.risk_pct != null ? Number(row.risk_pct) : null,
    r_multiple:  row.r_multiple != null ? Number(row.r_multiple) : null,
    setup:       row.setup ?? null,
    session:     row.session ?? null,
    note:        row.note ?? null,
    tags:        [],
  };
}

function buildEmptyMonthly(year: number, month: number) {
  return {
    year, month,
    trades: 0, wins: 0, losses: 0, breakeven: 0,
    netPnl: 0, winRate: null, profitFactor: null, expectancy: null,
    avgWin: null, avgLoss: null, avgR: null, returnTwr: null,
    maxDrawdown: null, payoffRatio: null,
    balance: 0, equity: 0, deposit: 0, withdrawal: 0,
    commission: 0, swap: 0,
    sharpeRatio: null, sortinoRatio: null,
    dailyStats: [],
  };
}
