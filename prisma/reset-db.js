/**
 * reset-db.js
 * Hapus SEMUA data dari semua tabel (kecuali module_map, settings, api_keys).
 * Data master tetap dipertahankan supaya backend langsung siap pakai.
 *
 * Jalankan: node prisma/reset-db.js
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('⚠️  Reset semua data transaksi dari database...\n');

  const [t, p, s, e] = await Promise.all([
    prisma.trade.deleteMany(),
    prisma.positionLive.deleteMany(),
    prisma.snapshotLatest.deleteMany(),
    prisma.equityPoint.deleteMany(),
  ]);

  console.log(`✓ trades deleted        : ${t.count}`);
  console.log(`✓ positions_live deleted: ${p.count}`);
  console.log(`✓ snapshots_latest deleted: ${s.count}`);
  console.log(`✓ equity_points deleted : ${e.count}`);

  // Verifikasi master data masih ada
  const modules  = await prisma.moduleMap.count();
  const settings = await prisma.setting.count();
  const apiKeys  = await prisma.apiKey.count();
  console.log(`\n✓ module_map  : ${modules} baris (dipertahankan)`);
  console.log(`✓ settings    : ${settings} baris (dipertahankan)`);
  console.log(`✓ api_keys    : ${apiKeys} baris (dipertahankan)`);
  console.log('\n🎉 Reset selesai. Database bersih dan siap menerima data dari EA.');
}

main()
  .catch(e => { console.error('Reset gagal:', e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
