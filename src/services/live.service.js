import prisma from '../config/prisma.js';

// Threshold disesuaikan untuk hosting gratis (Railway bisa delay/sleep)
const STALE_THRESHOLD   = 30;   // detik — masih LIVE
const OFFLINE_THRESHOLD = 300;  // 5 menit — baru OFFLINE (sebelumnya 60 detik, terlalu cepat)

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

export const buildLivePayload = (snap) => {
  const status  = getConnectionStatus(snap?.receivedAt);
  const payload = snap?.payload ?? {};

  // Posisi tetap tampil saat STALE — hanya dikosongkan saat benar-benar OFFLINE (> 5 menit)
  const positions = status === 'OFFLINE' ? [] : (payload.positions ?? []);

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
