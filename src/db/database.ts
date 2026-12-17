/**
 * Database layer — PostgreSQL via node-postgres (pg).
 * Semua query async; routes menggunakan await.
 */

import { Pool, PoolClient } from 'pg';

// ── Connection pool ───────────────────────────────────────────────────────────

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Fallback individual env vars jika DATABASE_URL tidak di-set
  host:     process.env.DB_HOST     ?? 'localhost',
  port:     Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME     ?? 'ea_dashboard',
  user:     process.env.DB_USER     ?? 'postgres',
  password: process.env.DB_PASSWORD ?? '',
  ssl:      process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max:      20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.error('[DB] Unexpected pool error:', err);
});

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Jalankan query dan kembalikan semua baris */
export async function query<T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[]
): Promise<T[]> {
  const res = await pool.query<T>(sql, params);
  return res.rows;
}

/** Jalankan query dan kembalikan baris pertama (atau undefined) */
export async function queryOne<T extends Record<string, unknown>>(
  sql: string,
  params?: unknown[]
): Promise<T | undefined> {
  const res = await pool.query<T>(sql, params);
  return res.rows[0];
}

/** Jalankan query tanpa return value (INSERT/UPDATE/DELETE) */
export async function execute(
  sql: string,
  params?: unknown[]
): Promise<void> {
  await pool.query(sql, params);
}

/** Jalankan fungsi dalam satu transaksi; rollback otomatis jika error */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Inisialisasi DB — jalankan schema migration */
export async function initDb(): Promise<void> {
  // Test koneksi
  const client = await pool.connect();
  try {
    const res = await client.query('SELECT version()');
    console.log('[DB] Connected to PostgreSQL:', res.rows[0].version);
  } finally {
    client.release();
  }

  // Jalankan schema (idempotent — semua pakai IF NOT EXISTS)
  const { runMigrations } = await import('./migrations');
  await runMigrations();

  console.log('[DB] Ready');
}
