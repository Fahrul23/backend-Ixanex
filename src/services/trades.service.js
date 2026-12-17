import prisma from '../config/prisma.js';

// ── Helpers ──────────────────────────────────────────────────────────────────

const normalizeTradeRow = (row) => ({
  id:          Number(row.positionId),
  ticket:      Number(row.positionId),
  symbol:      String(row.symbol ?? 'XAUUSDc'),
  type:        row.type,
  lot:         Number(row.lot),
  open_time:   row.openTime instanceof Date ? row.openTime.toISOString() : String(row.openTime),
  close_time:  row.closeTime instanceof Date ? row.closeTime.toISOString() : String(row.closeTime),
  open_price:  Number(row.openPrice),
  close_price: Number(row.closePrice),
  profit:      Number(row.profit),
  commission:  Number(row.commission ?? 0),
  swap:        Number(row.swap ?? 0),
  pips:        row.pips != null ? Number(row.pips) : 0,
  risk_pct:    row.riskPct != null ? Number(row.riskPct) : null,
  r_multiple:  row.rMultiple != null ? Number(row.rMultiple) : null,
  setup:       null,
  session:     row.session ?? null,
  note:        row.comment ?? null,
  tags:        [],
});

/** Rentang [awal bulan, awal bulan berikutnya) UTC */
const monthWindow = (year, month) => ({
  start: new Date(Date.UTC(year, month - 1, 1)),
  end: new Date(Date.UTC(year, month, 1)),
});

const buildEmptyMonthly = (year, month) => ({
  year, month,
  trades: 0, wins: 0, losses: 0, breakeven: 0,
  netPnl: 0, winRate: null, profitFactor: null, expectancy: null,
  avgWin: null, avgLoss: null, avgR: null, returnTwr: null,
  maxDrawdown: null, payoffRatio: null,
  balance: 0, equity: 0, deposit: 0, withdrawal: 0,
  commission: 0, swap: 0,
  sharpeRatio: null, sortinoRatio: null,
  dailyStats: [],
});

// ── Queries ───────────────────────────────────────────────────────────────────

/** Trade per bulan tertentu (filter rentang waktu, urut close desc) */
export const listTradesByMonth = async (alias, year, month) => {
  const { start, end } = monthWindow(year, month);
  const rows = await prisma.trade.findMany({
    where: { alias, closeTime: { gte: start, lt: end } },
    orderBy: { closeTime: 'desc' },
  });
  return rows.map(normalizeTradeRow);
};

/** Semua trade (dipakai Analytics & Journal) */
export const listAllTrades = async (alias) => {
  const rows = await prisma.trade.findMany({
    where: { alias },
    orderBy: { closeTime: 'desc' },
    take: 5000,
  });
  return rows.map(normalizeTradeRow);
};

/** Statistik bulanan + statistik harian (agregasi di memori) */
export const getMonthlyStats = async (alias, year, month) => {
  const { start, end } = monthWindow(year, month);
  const rows = await prisma.trade.findMany({
    where: { alias, closeTime: { gte: start, lt: end } },
    orderBy: { closeTime: 'asc' },
  });

  if (rows.length === 0) return buildEmptyMonthly(year, month);

  const profits = rows.map((r) => Number(r.profit));
  const wins = profits.filter((p) => p > 0);
  const losses = profits.filter((p) => p < 0);
  const breakeven = profits.filter((p) => p === 0).length;

  const grossWin = wins.reduce((s, v) => s + v, 0);
  const grossLoss = Math.abs(losses.reduce((s, v) => s + v, 0));
  const netPnl = profits.reduce((s, v) => s + v, 0);

  const avgWin = wins.length > 0 ? grossWin / wins.length : null;
  const avgLoss = losses.length > 0 ? -grossLoss / losses.length : null;
  const wr = rows.length > 0 ? wins.length / rows.length : null;
  const pf = grossLoss > 0 ? grossWin / grossLoss : null;
  const exp = avgWin !== null && avgLoss !== null && wr !== null
    ? wr * avgWin + (1 - wr) * avgLoss
    : null;

  const rMultiples = rows
    .map((r) => (r.rMultiple != null ? Number(r.rMultiple) : null))
    .filter((v) => v !== null);
  const avgR = rMultiples.length > 0
    ? rMultiples.reduce((s, v) => s + v, 0) / rMultiples.length
    : null;

  // Statistik harian (tanggal UTC)
  const dailyMap = new Map();
  for (const r of rows) {
    const date = r.closeTime.toISOString().slice(0, 10);
    const d = dailyMap.get(date) || { trades: 0, wins: 0, losses: 0, netPnl: 0, volume: 0 };
    const profit = Number(r.profit);
    d.trades += 1;
    if (profit > 0) d.wins += 1;
    else if (profit < 0) d.losses += 1;
    d.netPnl += profit;
    d.volume += Number(r.lot);
    dailyMap.set(date, d);
  }
  const dailyStats = [...dailyMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([date, d]) => ({ date, ...d }));

  return {
    year, month,
    trades: rows.length,
    wins: wins.length,
    losses: losses.length,
    breakeven,
    netPnl,
    winRate: wr,
    profitFactor: pf,
    expectancy: exp,
    avgWin,
    avgLoss,
    avgR,
    returnTwr: null,
    maxDrawdown: null,
    payoffRatio: avgWin !== null && avgLoss !== null && avgLoss !== 0
      ? Math.abs(avgWin / avgLoss)
      : null,
    balance: 0,
    equity: 0,
    deposit: 0,
    withdrawal: 0,
    commission: rows.reduce((s, r) => s + Number(r.commission ?? 0), 0),
    swap: rows.reduce((s, r) => s + Number(r.swap ?? 0), 0),
    sharpeRatio: null,
    sortinoRatio: null,
    dailyStats,
  };
};
