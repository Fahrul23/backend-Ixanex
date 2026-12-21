/**
 * clear-dummy.js
 * Hapus semua data dummy (alias "exness-demo") dari DB Railway.
 * Data master (module_map, settings, api_keys) TIDAK dihapus.
 *
 * Jalankan: node prisma/clear-dummy.js
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const DUMMY_ALIAS = 'exness-demo';

async function main() {
  console.log(`Menghapus data dummy alias="${DUMMY_ALIAS}"...`);

  const [t, p, s, e] = await Promise.all([
    prisma.trade.deleteMany({ where: { alias: DUMMY_ALIAS } }),
    prisma.positionLive.deleteMany({ where: { alias: DUMMY_ALIAS } }),
    prisma.snapshotLatest.deleteMany({ where: { alias: DUMMY_ALIAS } }),
    prisma.equityPoint.deleteMany({ where: { alias: DUMMY_ALIAS } }),
  ]);

  console.log(`✓ trades deleted        : ${t.count}`);
  console.log(`✓ positions_live deleted: ${p.count}`);
  console.log(`✓ snapshots deleted     : ${s.count}`);
  console.log(`✓ equity_points deleted : ${e.count}`);
  console.log('\nSelesai. DB Railway sekarang bersih dari data dummy.');
}

main()
  .catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
