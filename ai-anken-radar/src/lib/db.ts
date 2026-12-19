// SQLite（Node 標準の node:sqlite）。外部ネイティブ依存なし。
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const SCHEMA_VERSION = 2;

const DDL = `
CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dedupe_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  client TEXT,
  source TEXT NOT NULL DEFAULT 'その他',
  url TEXT,
  category TEXT NOT NULL DEFAULT 'その他',
  start_date TEXT,
  deadline TEXT,
  recruit_status TEXT NOT NULL DEFAULT '不明',
  reward INTEGER,
  reward_verified INTEGER NOT NULL DEFAULT 0,
  h_sales REAL, h_meeting REAL, h_dev REAL, h_test REAL, h_fix REAL, h_delivery REAL, h_total REAL,
  hours_verified INTEGER NOT NULL DEFAULT 0,
  skills TEXT NOT NULL DEFAULT '[]',
  difficulty INTEGER,
  requirements TEXT,
  description TEXT,
  expenses INTEGER,
  fee_rate REAL,
  fee_amount INTEGER,
  continuation TEXT NOT NULL DEFAULT '不明',
  fetched_at TEXT NOT NULL,
  source_checked INTEGER NOT NULL DEFAULT 0,
  major_risk INTEGER NOT NULL DEFAULT 0,
  skip_recommended INTEGER NOT NULL DEFAULT 0,
  risk_notes TEXT,
  status TEXT NOT NULL DEFAULT '未応募',
  is_sample INTEGER NOT NULL DEFAULT 0,
  act_revenue INTEGER, act_fee INTEGER, act_expense INTEGER, act_hours REAL,
  payment_due TEXT, paid_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_fetched ON jobs(fetched_at);

CREATE TABLE IF NOT EXISTS status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  at TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0, -- 人間の承認を得て遷移したか
  note TEXT
);
CREATE INDEX IF NOT EXISTS idx_hist_job ON status_history(job_id);

CREATE TABLE IF NOT EXISTS drafts (
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  content TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (job_id, kind)
);

CREATE TABLE IF NOT EXISTS sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rss','json')),
  url TEXT NOT NULL,
  site_label TEXT NOT NULL DEFAULT 'その他',
  keywords TEXT NOT NULL DEFAULT '[]',
  exclude_keywords TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  terms_confirmed INTEGER NOT NULL DEFAULT 0, -- 利用規約・取得許可を利用者が確認済み
  last_run_at TEXT,
  last_status TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  source_id INTEGER,
  source_name TEXT NOT NULL,
  fetched INTEGER NOT NULL DEFAULT 0,
  added INTEGER NOT NULL DEFAULT 0,
  duplicates INTEGER NOT NULL DEFAULT 0,
  filtered INTEGER NOT NULL DEFAULT 0,
  errors INTEGER NOT NULL DEFAULT 0,
  message TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

declare global {
  // eslint-disable-next-line no-var
  var __radarDb: DatabaseSync | undefined;
}

export function dbPath(): string {
  return process.env.RADAR_DB_PATH || path.join(process.cwd(), "data", "radar.db");
}

export function getDb(): DatabaseSync {
  if (globalThis.__radarDb) return globalThis.__radarDb;
  const p = dbPath();
  if (p !== ":memory:") fs.mkdirSync(path.dirname(p), { recursive: true });
  const db = new DatabaseSync(p);
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  const ver = (db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version;
  if (ver < SCHEMA_VERSION) {
    db.exec(DDL);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  }
  globalThis.__radarDb = db;
  return db;
}

/** テスト用: 接続を閉じて作り直す */
export function resetDbForTest() {
  globalThis.__radarDb?.close();
  globalThis.__radarDb = undefined;
}

export function tx<T>(fn: () => T): T {
  const db = getDb();
  db.exec("BEGIN");
  try {
    const r = fn();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
