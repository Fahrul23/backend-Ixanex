import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ── Master data ───────────────────────────────────────────────────────────────

const MODULES = [
  { magic: 99215,  name: 'TBO',     color: '#F59E0B' },
  { magic: 99102,  name: 'ARB',     color: '#3B82F6' },
  { magic: 77001,  name: 'GMP_MOM', color: '#8B5CF6' },
  { magic: 77002,  name: 'GMP_DON', color: '#10B981' },
  { magic: 77003,  name: 'GMP_RSI', color: '#EC4899' },
  { magic: 99301,  name: 'ASB',     color: '#F97316' },
  { magic: 770055, name: 'DNV3',    color: '#06B6D4' },
  { magic: 720001, name: 'ORB_XAU', color: '#34D399' },
  { magic: 99401,  name: 'GOTOBI',  color: '#A78BFA' },
  { magic: 99999,  name: 'TEST',    color: '#94A3B8' },
];

const SETTINGS = [
  { key: 'deposit_initial',    value: '10000' },
  { key: 'monthly_target_pct', value: '10' },
  { key: 'timezone',           value: 'Asia/Jakarta' },
];

// ── Dummy trade data ──────────────────────────────────────────────────────────

const ALIAS = 'exness-demo';

/** Buat array trade dummy realistis untuk 3 bulan terakhir */
function buildDummyTrades() {
  const moduleList = [
    { magic: 99215, name: 'TBO' },
    { magic: 99102, name: 'ARB' },
    { magic: 77001, name: 'GMP_MOM' },
    { magic: 99301, name: 'ASB' },
    { magic: 770055, name: 'DNV3' },
  ];

  const trades = [];
  let positionId = 800001;
  let balance = 10000;
  const basePrice = 2600;

  // Buat trade untuk 90 hari terakhir, ~2–4 trade per hari
  const now = new Date();
  for (let dayOffset = 89; dayOffset >= 0; dayOffset--) {
    const dayBase = new Date(now);
    dayBase.setDate(dayBase.getDate() - dayOffset);
    dayBase.setHours(0, 0, 0, 0);

    // 2–4 trade per hari
    const tradeCount = 2 + Math.floor(Math.random() * 3);
    for (let t = 0; t < tradeCount; t++) {
      const mod = moduleList[Math.floor(Math.random() * moduleList.length)];
      const type = Math.random() > 0.45 ? 'BUY' : 'SELL';
      const lot = parseFloat((0.05 + Math.random() * 0.20).toFixed(2));

      // Open time: antara jam 2–20 server
      const openHour = 2 + Math.floor(Math.random() * 18);
      const openTime = new Date(dayBase);
      openTime.setHours(openHour, Math.floor(Math.random() * 60), 0, 0);

      // Duration: 30 menit – 8 jam
      const durationMin = 30 + Math.floor(Math.random() * 450);
      const closeTime = new Date(openTime.getTime() + durationMin * 60 * 1000);

      // Pastikan close tidak lewat tengah malam
      if (closeTime.getDate() !== openTime.getDate()) {
        closeTime.setTime(openTime.getTime() + 60 * 60 * 1000);
      }

      // Harga open sekitar basePrice ± 50
      const openPrice = parseFloat((basePrice + (Math.random() - 0.5) * 100).toFixed(2));

      // 60% win, 40% loss — realistis untuk EA
      const isWin = Math.random() < 0.60;
      const pipMove = isWin
        ? 10 + Math.random() * 50   // win: +10 s/d +60 pip (1 pip = 0.1 XAU)
        : -(5 + Math.random() * 20); // loss: -5 s/d -25 pip
      const priceDiff = pipMove * 0.1;
      const closePrice = parseFloat(
        (type === 'BUY' ? openPrice + priceDiff : openPrice - priceDiff).toFixed(2)
      );

      // SL: 1–1.5R dari open
      const slDist = (5 + Math.random() * 15) * 0.1;
      const slInitial = parseFloat(
        (type === 'BUY' ? openPrice - slDist : openPrice + slDist).toFixed(2)
      );

      // Profit = priceDiff × lot × 100 (kontrak XAUUSDc standar Exness cent)
      const profitRaw = priceDiff * lot * 100 * (type === 'BUY' ? 1 : -1);
      const commission = parseFloat((-lot * 7).toFixed(2)); // ~$7/lot
      const swap = dayOffset > 3 && Math.random() > 0.7
        ? parseFloat((-0.5 - Math.random() * 1.5).toFixed(2))
        : 0;
      const profit = parseFloat((profitRaw + commission + swap).toFixed(2));
      balance = parseFloat((balance + profit).toFixed(2));

      // Pips & R-multiple
      const pips = parseFloat((pipMove).toFixed(1));
      const riskDist = Math.abs(openPrice - slInitial);
      const gained = type === 'BUY'
        ? closePrice - openPrice
        : openPrice - closePrice;
      const rMultiple = riskDist > 0
        ? parseFloat((gained / riskDist).toFixed(2))
        : null;

      // Session berdasarkan jam UTC open
      const utcHour = openTime.getUTCHours();
      const session =
        utcHour >= 0 && utcHour < 7  ? 'Asia' :
        utcHour >= 7 && utcHour < 12 ? 'London' :
        utcHour >= 12 && utcHour < 21 ? 'NY' : 'Closed';

      const closeReason = isWin ? 'tp' : (Math.random() > 0.3 ? 'sl' : 'ea');

      trades.push({
        positionId: BigInt(positionId++),
        alias: ALIAS,
        magic: mod.magic,
        moduleName: mod.name,
        symbol: 'XAUUSDc',
        type,
        lot,
        openTime,
        closeTime,
        openPrice,
        closePrice,
        slInitial,
        profit,
        commission,
        swap,
        comment: mod.name,
        closeReason,
        balanceAfter: balance,
        pips,
        riskPct: parseFloat((lot * slDist * 100 / balance * 100).toFixed(4)),
        rMultiple,
        session,
      });
    }
  }

  return trades;
}

/** Buat snapshot dummy (posisi terbuka saat ini) */
function buildDummySnapshot(currentBalance) {
  const now = new Date();
  const openTime = new Date(now);
  openTime.setHours(openTime.getHours() - 2);

  const positions = [
    {
      ticket: 999001,
      magic: 99215,
      symbol: 'XAUUSDc',
      type: 'BUY',
      lot: 0.10,
      open_time: openTime.toISOString(),
      open_price: 2648.50,
      price_now: 2651.20,
      sl: 2638.00,
      tp: 2668.00,
      locked: false,
      profit: 27.00,
      swap: 0,
      commission: -0.70,
      comment: 'TBO',
    },
    {
      ticket: 999002,
      magic: 99102,
      symbol: 'XAUUSDc',
      type: 'SELL',
      lot: 0.08,
      open_time: openTime.toISOString(),
      open_price: 2653.10,
      price_now: 2651.20,
      sl: 2663.00,
      tp: 2635.00,
      locked: false,
      profit: 15.20,
      swap: 0,
      commission: -0.56,
      comment: 'ARB',
    },
  ];

  return {
    alias: ALIAS,
    seq: 999,
    receivedAt: now,
    payload: {
      seq: 999,
      sent_at: now.toISOString(),
      account: {
        alias: ALIAS,
        currency: 'USD',
        symbol: 'XAUUSDc',
        balance: currentBalance,
        equity: currentBalance + 42.20,
        margin: 800,
        free_margin: currentBalance + 42.20 - 800,
        margin_level: ((currentBalance + 42.20) / 800) * 100,
        peak_balance: currentBalance + 300,
        ea_version: '3.9',
      },
      guards: {
        ddt_enabled: false,
        ddt_factor: 1.0,
        ddt_dd_pct: 0.0,
        cap_max_same_dir: 4,
        cap_buy_open: 1,
        cap_sell_open: 1,
        daily_loss_pct: 0.5,
        monthly_loss_pct: 3.2,
        kill_switch: false,
      },
      market: {
        bid: 2651.08,
        ask: 2651.20,
        spread_points: 12,
      },
      positions,
    },
  };
}

// ── Main seed ─────────────────────────────────────────────────────────────────

async function main() {
  // 1. Module map
  for (const m of MODULES) {
    await prisma.moduleMap.upsert({
      where: { magic: m.magic },
      update: { name: m.name, color: m.color },
      create: m,
    });
    console.log(`✓ module_map ${m.magic} -> ${m.name}`);
  }

  // 2. Settings
  for (const s of SETTINGS) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
    console.log(`✓ setting ${s.key}`);
  }

  // 3. API key
  const devKey = process.env.EA_API_KEY || 'dev-ea-key-change-in-production';
  const hash = crypto.createHash('sha256').update(devKey).digest('hex');
  await prisma.apiKey.upsert({
    where: { keyHash: hash },
    update: {},
    create: { label: 'dev-default', keyHash: hash },
  });
  console.log(`✓ api_keys dev-default (X-API-Key: ${devKey})`);

  // 4. Dummy trades
  const existing = await prisma.trade.count({ where: { alias: ALIAS } });
  if (existing > 0) {
    console.log(`ℹ️  Trade dummy sudah ada (${existing} baris), skip.`);
  } else {
    console.log('⏳ Membuat trade dummy (90 hari)...');
    const trades = buildDummyTrades();

    // Insert per batch 50 supaya tidak timeout
    const batchSize = 50;
    for (let i = 0; i < trades.length; i += batchSize) {
      const batch = trades.slice(i, i + batchSize);
      await prisma.trade.createMany({ data: batch });
      process.stdout.write(`   ${Math.min(i + batchSize, trades.length)}/${trades.length}\r`);
    }
    console.log(`\n✓ Trade dummy: ${trades.length} baris untuk alias "${ALIAS}"`);

    // 5. Dummy snapshot (posisi terbuka)
    const lastBalance = trades[trades.length - 1]?.balanceAfter ?? 10000;
    const snap = buildDummySnapshot(Number(lastBalance));
    await prisma.snapshotLatest.upsert({
      where: { alias: ALIAS },
      update: { seq: snap.seq, receivedAt: snap.receivedAt, payload: snap.payload },
      create: { alias: ALIAS, seq: snap.seq, receivedAt: snap.receivedAt, payload: snap.payload },
    });
    console.log(`✓ Snapshot dummy: 2 posisi terbuka untuk alias "${ALIAS}"`);

    // 6. Dummy positions_live
    await prisma.positionLive.deleteMany({ where: { alias: ALIAS } });
    const positions = snap.payload.positions;
    for (const pos of positions) {
      await prisma.positionLive.create({
        data: {
          ticket: BigInt(pos.ticket),
          alias: ALIAS,
          magic: pos.magic,
          moduleName: pos.comment,
          symbol: pos.symbol,
          type: pos.type,
          lot: pos.lot,
          openTime: new Date(pos.open_time),
          openPrice: pos.open_price,
          priceNow: pos.price_now,
          sl: pos.sl,
          tp: pos.tp,
          locked: pos.locked,
          profit: pos.profit,
          swap: pos.swap,
          commission: pos.commission,
          comment: pos.comment,
          updatedAt: new Date(),
        },
      });
    }
    console.log(`✓ PositionLive dummy: ${positions.length} posisi terbuka`);
  }

  console.log('\n🎉 Seed selesai!');
  console.log(`\nTest dengan:\n  GET http://localhost:3011/api/trades/all?alias=${ALIAS}`);
  console.log(`  GET http://localhost:3011/api/live/snapshot?alias=${ALIAS}`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
