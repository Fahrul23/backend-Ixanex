/**
 * Simulator — meniru EA MT5 mengirim data ke server
 * Jalankan: npm run sim
 */

const BASE_URL = process.env.SIM_URL || 'http://localhost:3011';
const API_KEY  = process.env.EA_API_KEY || 'dev-ea-key-change-in-production';
const ALIAS    = 'exness-cent-sim';

const MODULES = [
  { magic: 99215, name: 'TBO' },
  { magic: 99102, name: 'ARB' },
  { magic: 77001, name: 'GMP_MOM' },
  { magic: 77002, name: 'GMP_DON' },
];

let seq = 1;
let balance = 38_420.55;
let peak_balance = 41_200;
const positions = new Map();
let nextTicket = 880_100;
let basePrice = 4521.35;

const rand = (min, max) => min + Math.random() * (max - min);
const isoNow = () => new Date().toISOString();

async function post(path, body) {
  try {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      console.error(`[SIM] POST ${path} failed: ${res.status}`, await res.text());
    }
  } catch (err) {
    console.error(`[SIM] POST ${path} error:`, err);
  }
}

function openRandomPosition() {
  if (positions.size >= 4) return;

  const mod = MODULES[Math.floor(Math.random() * MODULES.length)];
  const type = Math.random() > 0.5 ? 'BUY' : 'SELL';
  const lot = parseFloat(rand(0.05, 0.20).toFixed(2));
  const slDist = rand(80, 150);
  const tpDist = rand(100, 300);

  const pos = {
    ticket: nextTicket++,
    magic: mod.magic,
    symbol: 'XAUUSDc',
    type,
    lot,
    open_time: isoNow(),
    open_price: basePrice,
    price_now: basePrice,
    sl: type === 'BUY' ? basePrice - slDist : basePrice + slDist,
    tp: type === 'BUY' ? basePrice + tpDist : basePrice - tpDist,
    locked: false,
    profit: 0,
    swap: 0,
    commission: 0,
    comment: mod.name,
  };

  positions.set(pos.ticket, pos);
  console.log(`[SIM] Open ${type} ${lot} @ ${basePrice.toFixed(2)} | ${mod.name} | ticket=${pos.ticket}`);
}

function closeRandomPosition() {
  if (positions.size === 0) return;

  const tickets = [...positions.keys()];
  const ticket = tickets[Math.floor(Math.random() * tickets.length)];
  const pos = positions.get(ticket);

  const profitPerPoint = pos.lot * 100;
  const priceDiff = pos.price_now - pos.open_price;
  const profit = pos.type === 'BUY'
    ? priceDiff * profitPerPoint
    : -priceDiff * profitPerPoint;

  balance += profit;
  if (balance > peak_balance) peak_balance = balance;

  const closeReason = profit > 0 ? 'tp' : 'sl';

  post('/api/ingest/trades', {
    alias: ALIAS,
    trades: [{
      position_id: pos.ticket,
      magic: pos.magic,
      symbol: pos.symbol,
      type: pos.type,
      lot: pos.lot,
      open_time: pos.open_time,
      close_time: isoNow(),
      open_price: pos.open_price,
      close_price: pos.price_now,
      sl_initial: pos.sl,
      profit,
      commission: 0,
      swap: 0,
      comment: pos.comment,
      close_reason: closeReason,
      balance_after: balance,
    }],
  });

  positions.delete(ticket);
  console.log(`[SIM] Close ticket=${ticket} profit=${profit.toFixed(2)} (${closeReason})`);
}

async function tick() {
  basePrice += rand(-0.8, 0.8);

  for (const pos of positions.values()) {
    pos.price_now = basePrice;
    const profitPerPoint = pos.lot * 100;
    const priceDiff = pos.price_now - pos.open_price;
    pos.profit = pos.type === 'BUY'
      ? priceDiff * profitPerPoint
      : -priceDiff * profitPerPoint;

    if (pos.type === 'BUY' && pos.price_now > pos.open_price + 50) pos.locked = true;
    if (pos.type === 'SELL' && pos.price_now < pos.open_price - 50) pos.locked = true;
  }

  const floatingTotal = [...positions.values()].reduce((s, p) => s + p.profit, 0);
  const equity = balance + floatingTotal;

  const payload = {
    seq: seq++,
    sent_at: isoNow(),
    account: {
      alias: ALIAS,
      currency: 'USC',
      symbol: 'XAUUSDc',
      balance,
      equity,
      margin: positions.size * 500,
      free_margin: equity - positions.size * 500,
      margin_level: positions.size > 0 ? (equity / (positions.size * 500)) * 100 : 0,
      peak_balance,
      ea_version: '3.20',
    },
    guards: {
      ddt_enabled: floatingTotal / balance < -0.05,
      ddt_factor: floatingTotal / balance < -0.1 ? 0.25 : floatingTotal / balance < -0.05 ? 0.5 : 1.0,
      ddt_dd_pct: Math.abs(Math.min(0, (floatingTotal / balance) * 100)),
      cap_max_same_dir: 3,
      cap_buy_open: [...positions.values()].filter((p) => p.type === 'BUY').length,
      cap_sell_open: [...positions.values()].filter((p) => p.type === 'SELL').length,
      daily_loss_pct: rand(-2, 3),
      monthly_loss_pct: rand(0, 15),
      kill_switch: false,
    },
    market: {
      bid: basePrice - 0.12,
      ask: basePrice,
      spread_points: 24,
    },
    positions: [...positions.values()],
  };

  await post('/api/ingest/snapshot', payload);
}

async function main() {
  console.log(`[SIM] Starting simulator -> ${BASE_URL}`);
  console.log(`[SIM] API Key: ${API_KEY}`);
  console.log('[SIM] Press Ctrl+C to stop\n');

  await new Promise((r) => setTimeout(r, 1000));

  openRandomPosition();
  if (Math.random() > 0.5) openRandomPosition();

  setInterval(async () => {
    await tick();

    if (Math.random() < 0.05) openRandomPosition();
    if (Math.random() < 0.04 && positions.size > 0) closeRandomPosition();
  }, 2000);
}

main();
