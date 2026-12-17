/**
 * Database migrations — idempotent, dijalankan setiap startup.
 * Urutan: 001, 002, dst. Jangan hapus migration lama.
 */

import { pool } from './database';

const MIGRATIONS: Array<{ id: string; sql: string }> = [
  {
    id: '001_initial_schema',
    sql: `
      -- Tracking tabel migrasi
      CREATE TABLE IF NOT EXISTS _migrations (
        id         TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      -- Pemetaan magic number → nama modul EA
      CREATE TABLE IF NOT EXISTS module_map (
        magic      INTEGER PRIMARY KEY,
        name       TEXT    NOT NULL,
        color      TEXT    NOT NULL DEFAULT '#94A3B8',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      INSERT INTO module_map (magic, name, color) VALUES
        (99215, 'TBO',       '#F59E0B'),
        (99102, 'ARB',       '#3B82F6'),
        (77001, 'GMP_MOM',   '#8B5CF6'),
        (77002, 'GMP_DON',   '#10B981'),
        (77003, 'GMP_RSI',   '#EC4899'),
        (720001,'ORB_XAU',   '#34D399')
      ON CONFLICT (magic) DO NOTHING;

      -- Snapshot terakhir per akun (satu baris per alias)
      CREATE TABLE IF NOT EXISTS snapshots_latest (
        alias       TEXT PRIMARY KEY,
        seq         INTEGER     NOT NULL DEFAULT 0,
        received_at TIMESTAMPTZ NOT NULL,
        payload     JSONB       NOT NULL
      );

      -- Posisi terbuka live
      CREATE TABLE IF NOT EXISTS positions_live (
        ticket      BIGINT PRIMARY KEY,
        alias       TEXT   NOT NULL,
        magic       INTEGER NOT NULL,
        module_name TEXT   NOT NULL,
        symbol      TEXT   NOT NULL DEFAULT 'XAUUSDc',
        type        TEXT   NOT NULL CHECK (type IN ('BUY','SELL')),
        lot         NUMERIC(10,2) NOT NULL,
        open_time   TIMESTAMPTZ NOT NULL,
        open_price  NUMERIC(18,5) NOT NULL,
        price_now   NUMERIC(18,5) NOT NULL,
        sl          NUMERIC(18,5) NOT NULL DEFAULT 0,
        tp          NUMERIC(18,5) NOT NULL DEFAULT 0,
        locked      BOOLEAN NOT NULL DEFAULT FALSE,
        profit      NUMERIC(14,2) NOT NULL DEFAULT 0,
        swap        NUMERIC(14,2) NOT NULL DEFAULT 0,
        commission  NUMERIC(14,2) NOT NULL DEFAULT 0,
        comment     TEXT,
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_positions_alias ON positions_live(alias);

      -- Trade yang sudah ditutup (histori lengkap)
      CREATE TABLE IF NOT EXISTS trades (
        position_id   BIGINT PRIMARY KEY,
        alias         TEXT   NOT NULL,
        magic         INTEGER NOT NULL,
        module_name   TEXT   NOT NULL,
        symbol        TEXT   NOT NULL DEFAULT 'XAUUSDc',
        type          TEXT   NOT NULL CHECK (type IN ('BUY','SELL')),
        lot           NUMERIC(10,2) NOT NULL,
        open_time     TIMESTAMPTZ NOT NULL,
        close_time    TIMESTAMPTZ NOT NULL,
        open_price    NUMERIC(18,5) NOT NULL,
        close_price   NUMERIC(18,5) NOT NULL,
        sl_initial    NUMERIC(18,5) NOT NULL DEFAULT 0,
        profit        NUMERIC(14,2) NOT NULL,
        commission    NUMERIC(14,2) NOT NULL DEFAULT 0,
        swap          NUMERIC(14,2) NOT NULL DEFAULT 0,
        comment       TEXT,
        close_reason  TEXT,
        balance_after NUMERIC(14,2),
        -- Enrichment dihitung server-side
        pips          NUMERIC(10,1),
        risk_pct      NUMERIC(8,4),
        r_multiple    NUMERIC(8,2),
        session       TEXT,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE INDEX IF NOT EXISTS idx_trades_alias       ON trades(alias);
      CREATE INDEX IF NOT EXISTS idx_trades_close_time  ON trades(alias, close_time DESC);
      CREATE INDEX IF NOT EXISTS idx_trades_symbol      ON trades(alias, symbol);

      -- Seri equity untuk drawdown chart
      CREATE TABLE IF NOT EXISTS equity_points (
        id         BIGSERIAL PRIMARY KEY,
        alias      TEXT   NOT NULL,
        t          TIMESTAMPTZ NOT NULL,
        balance    NUMERIC(14,2) NOT NULL,
        equity     NUMERIC(14,2) NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_equity_alias_t ON equity_points(alias, t DESC);

      -- API Keys (hash sha256)
      CREATE TABLE IF NOT EXISTS api_keys (
        id         SERIAL PRIMARY KEY,
        label      TEXT   NOT NULL,
        key_hash   TEXT   NOT NULL UNIQUE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        revoked    BOOLEAN NOT NULL DEFAULT FALSE
      );

      -- Settings aplikasi
      CREATE TABLE IF NOT EXISTS settings (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      INSERT INTO settings (key, value) VALUES
        ('deposit_initial',    '10000'),
        ('monthly_target_pct', '10'),
        ('timezone',           'Asia/Jakarta')
      ON CONFLICT (key) DO NOTHING;
    `,
  },
];

export async function runMigrations(): Promise<void> {
  // Pastikan tabel migrasi ada
  await pool.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id         TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  for (const m of MIGRATIONS) {
    const applied = await pool.query(
      'SELECT id FROM _migrations WHERE id = $1',
      [m.id]
    );
    if (applied.rows.length > 0) {
      console.log(`[DB] Migration ${m.id} already applied, skipping`);
      continue;
    }

    console.log(`[DB] Applying migration: ${m.id}`);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(m.sql);
      await client.query('INSERT INTO _migrations (id) VALUES ($1)', [m.id]);
      await client.query('COMMIT');
      console.log(`[DB] Migration ${m.id} applied successfully`);
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`[DB] Migration ${m.id} FAILED:`, err);
      throw err;
    } finally {
      client.release();
    }
  }
}
