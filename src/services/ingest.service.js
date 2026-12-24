import prisma from '../config/prisma.js';
import { hub } from '../sse/hub.js';

// ── Helpers enrichment ────────────────────────────────────────────────────────

const getModuleName = async (magic) => {
  const row = await prisma.moduleMap.findUnique({
    where: { magic },
    select: { name: true },
  });
  return row?.name || `MAGIC_${magic}`;
};

const calcSession = (openTimeIso) => {
  const h = new Date(openTimeIso).getUTCHours();
  if (h >= 0 && h < 7)   return 'Asia';
  if (h >= 7 && h < 12)  return 'London';
  if (h >= 12 && h < 21) return 'NY';
  return 'Closed';
};

const calcPips = (symbol, openPrice, closePrice, type) => {
  const diff = type === 'BUY' ? closePrice - openPrice : openPrice - closePrice;
  const sym  = symbol.toUpperCase();
  if (sym.includes('XAU') || sym.includes('GOLD')) return parseFloat((diff / 0.1).toFixed(1));
  if (sym.includes('JPY'))                          return parseFloat((diff / 0.01).toFixed(1));
  if (sym.includes('NAS') || sym.includes('US30') || sym.includes('SPX')) return parseFloat(diff.toFixed(1));
  return parseFloat((diff / 0.0001).toFixed(1));
};

const calcRMultiple = (openPrice, closePrice, slInitial, type) => {
  if (!slInitial || slInitial === 0) return null;
  const risk = Math.abs(openPrice - slInitial);
  if (risk === 0) return null;
  const gained = type === 'BUY' ? closePrice - openPrice : openPrice - closePrice;
  return parseFloat((gained / risk).toFixed(2));
};

// ── Snapshot ──────────────────────────────────────────────────────────────────

/**
 * Simpan snapshot dari satu EA.
 *
 * OPSI B — multi-EA support per akun:
 * - `positions_live` hanya di-update untuk magic yang dikirim EA ini.
 *   Posisi dari EA lain (magic berbeda) TIDAK disentuh.
 * - `snapshots_latest` menyimpan payload EA ini per seq.
 *   Saat frontend membaca snapshot, backend menggabungkan posisi dari
 *   semua EA (baca dari positions_live) dengan account/guards/market EA terbaru.
 */
export const saveSnapshot = async (data) => {
  const alias      = data.account.alias;
  const serverTime = new Date();

  // Cek seq — abaikan snapshot lebih lama DARI EA YANG SAMA
  // (kita pakai seq per alias, EA berbeda bisa punya seq berbeda)
  const latest = await prisma.snapshotLatest.findUnique({
    where:  { alias },
    select: { seq: true, payload: true },
  });

  // Kumpulkan magic yang ada di snapshot ini
  const magicsInSnapshot = [...new Set(data.positions.map(p => p.magic))];

  // Resolve nama modul
  const moduleNames = new Map();
  for (const pos of data.positions) {
    if (!moduleNames.has(pos.magic)) {
      moduleNames.set(pos.magic, await getModuleName(pos.magic));
    }
  }

  await prisma.$transaction(async (tx) => {
    // ── 1. Simpan/update snapshot terakhir ──────────────────────────
    // Payload yang disimpan adalah data EA ini. Frontend akan menggabungkan
    // posisi dari semua EA lewat positions_live saat membangun response.
    await tx.snapshotLatest.upsert({
      where:  { alias },
      update: { seq: data.seq, receivedAt: serverTime, payload: data },
      create: { alias, seq: data.seq, receivedAt: serverTime, payload: data },
    });

    // ── 2. Update positions_live — HANYA untuk magic milik EA ini ───
    const tickets = data.positions.map(p => BigInt(p.ticket));

    if (magicsInSnapshot.length > 0) {
      // Hapus posisi yang magic-nya ada di snapshot ini tapi ticketnya
      // tidak dikirim (artinya sudah ditutup di MT5 sejak snapshot terakhir)
      const deleteWhere = {
        alias,
        magic: { in: magicsInSnapshot },
      };
      if (tickets.length > 0) {
        deleteWhere.ticket = { notIn: tickets };
      }
      await tx.positionLive.deleteMany({ where: deleteWhere });
    }
    // Kalau snapshot kosong tapi magicsInSnapshot = [] (tidak ada posisi)
    // → tidak hapus apapun, biarkan posisi EA lain tetap ada

    // ── 3. Upsert setiap posisi yang dikirim EA ini ──────────────────
    for (const pos of data.positions) {
      const moduleName = moduleNames.get(pos.magic) || `MAGIC_${pos.magic}`;
      await tx.positionLive.upsert({
        where:  { ticket: BigInt(pos.ticket) },
        update: {
          priceNow:  pos.price_now,
          profit:    pos.profit,
          locked:    pos.locked ?? false,
          sl:        pos.sl ?? 0,
          tp:        pos.tp ?? 0,
          updatedAt: serverTime,
        },
        create: {
          ticket:     BigInt(pos.ticket),
          alias,
          magic:      pos.magic,
          moduleName,
          symbol:     pos.symbol || 'XAUUSDc',
          type:       pos.type,
          lot:        pos.lot,
          openTime:   new Date(pos.open_time),
          openPrice:  pos.open_price,
          priceNow:   pos.price_now,
          sl:         pos.sl ?? 0,
          tp:         pos.tp ?? 0,
          locked:     pos.locked ?? false,
          profit:     pos.profit,
          swap:       pos.swap ?? 0,
          commission: pos.commission ?? 0,
          comment:    pos.comment ?? '',
          updatedAt:  serverTime,
        },
      });
    }
  });

  // ── 4. Ambil SEMUA posisi live alias ini (dari semua EA) untuk SSE ─
  const allPositions = await prisma.positionLive.findMany({
    where: { alias },
  });

  const positionsForBroadcast = allPositions.map(p => ({
    ticket:      Number(p.ticket),
    magic:       p.magic,
    module_name: p.moduleName,
    symbol:      p.symbol,
    type:        p.type,
    lot:         Number(p.lot),
    open_time:   p.openTime.toISOString(),
    open_price:  Number(p.openPrice),
    price_now:   Number(p.priceNow),
    sl:          Number(p.sl),
    tp:          Number(p.tp),
    locked:      p.locked,
    profit:      Number(p.profit),
    swap:        Number(p.swap),
    commission:  Number(p.commission),
    comment:     p.comment ?? '',
  }));

  hub.broadcast('snapshot', {
    account:     data.account,
    guards:      data.guards,
    market:      data.market,
    positions:   positionsForBroadcast,
    received_at: serverTime.toISOString(),
    status:      'LIVE',
  }, alias);

  return { ignored: false };
};

// ── Trades tertutup ───────────────────────────────────────────────────────────

export const saveTrades = async (alias, trades) => {
  const inserted = [];

  await prisma.$transaction(async (tx) => {
    for (const t of trades) {
      const exists = await tx.trade.findUnique({
        where:  { positionId: BigInt(t.position_id) },
        select: { positionId: true },
      });
      if (exists) continue;

      const moduleName = await getModuleName(t.magic);
      const symbol     = t.symbol || 'XAUUSDc';
      const pips       = calcPips(symbol, t.open_price, t.close_price, t.type);
      const rMultiple  = calcRMultiple(t.open_price, t.close_price, t.sl_initial ?? 0, t.type);
      const session    = calcSession(t.open_time);

      await tx.trade.create({
        data: {
          positionId:   BigInt(t.position_id),
          alias,
          magic:        t.magic,
          moduleName,
          symbol,
          type:         t.type,
          lot:          t.lot,
          openTime:     new Date(t.open_time),
          closeTime:    new Date(t.close_time),
          openPrice:    t.open_price,
          closePrice:   t.close_price,
          slInitial:    t.sl_initial ?? 0,
          profit:       t.profit,
          commission:   t.commission ?? 0,
          swap:         t.swap ?? 0,
          comment:      t.comment ?? '',
          closeReason:  t.close_reason ?? 'unknown',
          balanceAfter: t.balance_after ?? null,
          pips,
          riskPct:      t.risk_pct ?? null,
          rMultiple,
          session,
        },
      });

      inserted.push(t);
      hub.broadcast('trade_closed', {
        ...t,
        module_name: moduleName,
        pips,
        r_multiple: rMultiple,
        session,
      }, alias);
    }
  });

  return inserted;
};

// ── Titik equity ─────────────────────────────────────────────────────────────

export const saveEquityPoints = async (alias, points) => {
  await prisma.equityPoint.createMany({
    data: points.map(p => ({
      alias,
      t:       new Date(p.t),
      balance: p.balance,
      equity:  p.equity,
    })),
  });
  return points.length;
};
