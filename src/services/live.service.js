import prisma from '../config/prisma.js';

const STALE_THRESHOLD = 15;   // detik
const OFFLINE_THRESHOLD = 60; // detik

export const getConnectionStatus = (receivedAt) => {
  if (!receivedAt) return 'OFFLINE';
  const age = (Date.now() - new Date(receivedAt).getTime()) / 1000;
  if (age <= STALE_THRESHOLD) return 'LIVE';
  if (age <= OFFLINE_THRESHOLD) return 'STALE';
  return 'OFFLINE';
};

/**
 * Ambil snapshot per alias; jatuh balik ke snapshot terbaru bila alias
 * belum tercatat (akun tunggal / alias EA berupa login MT5).
 */
export const getSnapshot = async (alias) => {
  const snap = await prisma.snapshotLatest.findUnique({ where: { alias } });
  if (snap) return snap;
  return prisma.snapshotLatest.findFirst({
    orderBy: { receivedAt: 'desc' },
  });
};

/**
 * Bentuk payload live untuk HTTP/SSE — bentuk field identik dengan versi lama.
 */
export const buildLivePayload = (snap) => {
  const status = getConnectionStatus(snap?.receivedAt);
  const payload = snap?.payload ?? {};
  const positions = status === 'OFFLINE' ? [] : payload.positions ?? [];

  return {
    status,
    received_at: snap ? snap.receivedAt.toISOString() : null,
    account: payload.account ?? null,
    guards: payload.guards ?? null,
    market: payload.market ?? null,
    positions,
  };
};

/** Snapshot heartbeat: cukup received_at terbaru (akun manapun). */
export const getLatestReceivedAt = async () => {
  const snap = await prisma.snapshotLatest.findFirst({
    orderBy: { receivedAt: 'desc' },
    select: { receivedAt: true },
  });
  return snap?.receivedAt ?? null;
};
