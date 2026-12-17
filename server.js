import 'dotenv/config';
import app from './src/app.js';
import prisma from './src/config/prisma.js';

const PORT = process.env.PORT || 3011;

/**
 * Fail-fast environment check — hindari error halus saat runtime.
 */
const validateEnv = () => {
  const missing = [];
  if (!process.env.DATABASE_URL) missing.push('DATABASE_URL');
  if (missing.length > 0) {
    console.error(`❌ Environment belum lengkap. Missing: ${missing.join(', ')}`);
    console.error('   Salin .env.example menjadi .env lalu isi nilainya.');
    process.exit(1);
  }
  if (!process.env.EA_API_KEY || process.env.EA_API_KEY === 'dev-ea-key-change-in-production') {
    console.warn('⚠️  EA_API_KEY masih default — ganti di produksi.');
  }
};

/**
 * Start server & test database connection
 */
const startServer = async () => {
  validateEnv();

  try {
    await prisma.$connect();
    console.log('✅ Database connected successfully');

    const { seedDevApiKey } = await import('./src/middleware/apiKeyAuth.js');
    await seedDevApiKey();

    app.listen(PORT, () => {
      console.log(`\n🚀 PTrack Server  →  http://localhost:${PORT}`);
      console.log(`   Health  →  http://localhost:${PORT}/healthz`);
      console.log(`   SSE     →  http://localhost:${PORT}/api/live/stream`);
      console.log(`   Trades  →  http://localhost:${PORT}/api/trades/all\n`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    await prisma.$disconnect();
    process.exit(1);
  }
};

// Graceful shutdown
const gracefulShutdown = async (signal) => {
  console.log(`\n⚠️  ${signal} received. Shutting down gracefully...`);
  await prisma.$disconnect();
  console.log('🔌 Database disconnected');
  process.exit(0);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

startServer();
