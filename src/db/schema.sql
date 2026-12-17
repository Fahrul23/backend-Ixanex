-- EA Live Dashboard - Database Schema

-- Pemetaan magic number ke nama modul
CREATE TABLE IF NOT EXISTS module_map (
  magic     INTEGER PRIMARY KEY,
  name      TEXT    NOT NULL,
  color     TEXT    NOT NULL DEFAULT '#94A3B8',
  created_at TEXT   NOT NULL DEFAULT (datetime('now'))
);

-- Seed default modules
INSERT OR IGNORE INTO module_map (magic, name, color) VALUES
  (99215, 'TBO',     '#F59E0B'),
  (99102, 'ARB',     '#3B82F6'),
  (77001, 'GMP_MOM', '#8B5CF6'),
  (77002, 'GMP_DON', '#10B981'),
  (77003, 'GMP_RSI', '#EC4899');

-- Snapshot terakhir per akun
CREATE TABLE IF NOT EXISTS snapshots_latest (
  alias         TEXT PRIMARY KEY,
  seq           INTEGER NOT NULL DEFAULT 0,
  received_at   TEXT    NOT NULL,
  payload       TEXT    NOT NULL  -- JSON blob
);

-- Posisi terbuka live
CREATE TABLE IF NOT EXISTS positions_live (
  ticket        INTEGER PRIMARY KEY,
  alias         TEXT    NOT NULL,
  magic         INTEGER NOT NULL,
  module_name   TEXT    NOT NULL,
  type          TEXT    NOT NULL,  -- BUY | SELL
  lot           REAL    NOT NULL,
  open_time     TEXT    NOT NULL,
  open_price    REAL    NOT NULL,
  price_now     REAL    NOT NULL,
  sl            REAL,
  tp            REAL,
  locked        INTEGER NOT NULL DEFAULT 0,
  profit        REAL    NOT NULL DEFAULT 0,
  swap          REAL    NOT NULL DEFAULT 0,
  commission    REAL    NOT NULL DEFAULT 0,
  comment       TEXT,
  updated_at    TEXT    NOT NULL
);

-- Trade yang sudah ditutup
CREATE TABLE IF NOT EXISTS trades (
  position_id   INTEGER PRIMARY KEY,
  alias         TEXT    NOT NULL,
  magic         INTEGER NOT NULL,
  module_name   TEXT    NOT NULL,
  type          TEXT    NOT NULL,
  lot           REAL    NOT NULL,
  open_time     TEXT    NOT NULL,
  close_time    TEXT    NOT NULL,
  open_price    REAL    NOT NULL,
  close_price   REAL    NOT NULL,
  sl_initial    REAL,
  profit        REAL    NOT NULL,
  commission    REAL    NOT NULL DEFAULT 0,
  swap          REAL    NOT NULL DEFAULT 0,
  comment       TEXT,
  close_reason  TEXT,
  balance_after REAL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Seri equity untuk drawdown
CREATE TABLE IF NOT EXISTS equity_points (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  alias       TEXT    NOT NULL,
  t           TEXT    NOT NULL,
  balance     REAL    NOT NULL,
  equity      REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_equity_alias_t ON equity_points(alias, t);

-- API Keys (hash sha256)
CREATE TABLE IF NOT EXISTS api_keys (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  label       TEXT    NOT NULL,
  key_hash    TEXT    NOT NULL UNIQUE,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  revoked     INTEGER NOT NULL DEFAULT 0
);

-- Settings
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT OR IGNORE INTO settings (key, value) VALUES
  ('deposit_initial', '10000'),
  ('monthly_target_pct', '10'),
  ('timezone', 'Asia/Jakarta');
