import prisma from '../config/prisma.js';

const STALE_THRESHOLD   = 30;   // detik
const OFFLINE_THRESHOLD = 300;  // 5 menit

export const getConnectionStatus = (receivedAt) => {
  if (!receivedAt) return 'OFFLINE';
  const age = (Date.now() - new Date(receivedAt).getTime()) / 1000;
  if (age <= STALE_THRESHOLD)   return 'LIVE';
  if (age <= OFFLINE_THRESHOLD) return 'STALE';
  return 'OFFLINE';
};

export const getSnapshot = async (alias) => {
  const snap = await prisma.snapshotLatest.findUnique({ where: { alias } });
  if (snap) return snap;
  return prisma.snapshotLatest.findFirst({
    orderBy: { receivedAt: 'desc' },
  });
};

/**
 * Bangun payload live:
 * - account / guards / market → dari snapshot terakhir EA manapun
 * - positions → dari positions_live (gabungan semua EA yang kirim ke alias ini)
 *
 * Ini memastikan posisi dari Gotobi DAN TBO keduanya tampil
 * meski snapshot terakhir hanya dikirim salah satu EA.
 */
export const buildLivePayload = async (snap) => {
  const status  = getConnectionStatus(snap?.receivedAt);
  const payload = snap?.payload ?? {};

  let positions = [];
  if (status !== 'OFFLINE' && snap) {
    // Ambil semua posisi live dari DB (semua EA)
    const rows = await prisma.positionLive.findMany({
      where: { alias: snap.alias },
    });
    positions = rows.map(p => ({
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
  }

  return {
    status,
    received_at: snap ? snap.receivedAt.toISOString() : null,
    account:     payload.account  ?? null,
    guards:      payload.guards   ?? null,
    market:      payload.market   ?? null,
    positions,
  };
};

export const getLatestReceivedAt = async () => {
  const snap = await prisma.snapshotLatest.findFirst({
    orderBy: { receivedAt: 'desc' },
    select:  { receivedAt: true },
  });
  return snap?.receivedAt ?? null;
};
