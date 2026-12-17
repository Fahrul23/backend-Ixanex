import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const MODULES = [
  { magic: 99215,  name: 'TBO',     color: '#F59E0B' },
  { magic: 99102,  name: 'ARB',     color: '#3B82F6' },
  { magic: 77001,  name: 'GMP_MOM', color: '#8B5CF6' },
  { magic: 77002,  name: 'GMP_DON', color: '#10B981' },
  { magic: 77003,  name: 'GMP_RSI', color: '#EC4899' },
  { magic: 99301,  name: 'ASB',     color: '#F97316' },
  { magic: 770055, name: 'DNV3',    color: '#06B6D4' },
  { magic: 720001, name: 'ORB_XAU', color: '#34D399' },
];

const SETTINGS = [
  { key: 'deposit_initial',    value: '10000' },
  { key: 'monthly_target_pct', value: '10' },
  { key: 'timezone',           value: 'Asia/Jakarta' },
];

async function main() {
  for (const m of MODULES) {
    await prisma.moduleMap.upsert({
      where: { magic: m.magic },
      update: { name: m.name, color: m.color },
      create: m,
    });
    console.log(`✓ module_map ${m.magic} -> ${m.name}`);
  }

  for (const s of SETTINGS) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
    console.log(`✓ setting ${s.key}`);
  }

  const devKey = process.env.EA_API_KEY || 'dev-ea-key-change-in-production';
  const hash = crypto.createHash('sha256').update(devKey).digest('hex');
  await prisma.apiKey.upsert({
    where: { keyHash: hash },
    update: {},
    create: { label: 'dev-default', keyHash: hash },
  });
  console.log(`✓ api_keys dev-default (X-API-Key: ${devKey})`);
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
