import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_ADMIN_HASH, generateSessionSecret } from './auth.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'budget.sqlite');

export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export function fiscalYearDates(yearBe: number): { startDate: string; endDate: string } {
  const yearCe = yearBe - 543;
  return {
    startDate: `${yearCe - 1}-10-01`,
    endDate: `${yearCe}-09-30`,
  };
}

export function initSchema(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS fiscal_years (
      year_be INTEGER PRIMARY KEY,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fiscal_year_be INTEGER NOT NULL,
      code TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      plan_group TEXT NOT NULL DEFAULT '',
      agency TEXT NOT NULL DEFAULT 'สำนักงานคณะกรรมการอาหารและยา',
      fund_source TEXT NOT NULL DEFAULT 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
      deduction_mode TEXT NOT NULL DEFAULT 'ตัดเอง',
      planned_budget REAL NOT NULL DEFAULT 0,
      allocated_budget REAL NOT NULL DEFAULT 0,
      allocation_status TEXT NOT NULL DEFAULT 'allocated',
      allocation_note TEXT NOT NULL DEFAULT '',
      installment1_amount REAL NOT NULL DEFAULT 0,
      installment1_doc TEXT NOT NULL DEFAULT '',
      installment2_amount REAL NOT NULL DEFAULT 0,
      installment2_doc TEXT NOT NULL DEFAULT '',
      installment3_amount REAL NOT NULL DEFAULT 0,
      installment3_doc TEXT NOT NULL DEFAULT '',
      close_date TEXT NOT NULL,
      alert_days_before INTEGER DEFAULT NULL,
      project_status TEXT NOT NULL DEFAULT 'active',
      closed_at TEXT DEFAULT NULL,
      is_recurring INTEGER NOT NULL DEFAULT 1,
      parent_project_id INTEGER DEFAULT NULL,
      carryover_type TEXT NOT NULL DEFAULT 'new',
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (fiscal_year_be) REFERENCES fiscal_years(year_be) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sub_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      allocated_amount REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      sub_allocation_id INTEGER DEFAULT NULL,
      seq_no INTEGER NOT NULL DEFAULT 1,
      approval_doc TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      committed_amount REAL NOT NULL DEFAULT 0,
      is_unknown_amount INTEGER NOT NULL DEFAULT 0,
      commitment_date TEXT NOT NULL DEFAULT '',
      disbursement_doc TEXT NOT NULL DEFAULT '',
      tx_date TEXT NOT NULL DEFAULT '',
      month_label TEXT NOT NULL DEFAULT '',
      disbursed_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'disbursed',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      FOREIGN KEY (sub_allocation_id) REFERENCES sub_allocations(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS revision_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      previous_budget REAL NOT NULL DEFAULT 0,
      new_budget REAL NOT NULL DEFAULT 0,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS staff_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'staff',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_projects_fy ON projects(fiscal_year_be);
    CREATE INDEX IF NOT EXISTS idx_tx_project ON transactions(project_id);
    CREATE INDEX IF NOT EXISTS idx_sub_project ON sub_allocations(project_id);
    CREATE INDEX IF NOT EXISTS idx_rev_project ON revision_logs(project_id);
  `);

  // Safe idempotent migrations for existing SQLite databases
  const txCols = db.prepare('PRAGMA table_info(transactions)').all() as { name: string }[];
  const colNames = new Set(txCols.map((c) => c.name));
  if (!colNames.has('is_unknown_amount')) {
    db.exec('ALTER TABLE transactions ADD COLUMN is_unknown_amount INTEGER NOT NULL DEFAULT 0;');
  }
  if (!colNames.has('commitment_date')) {
    db.exec("ALTER TABLE transactions ADD COLUMN commitment_date TEXT NOT NULL DEFAULT '';");
    db.exec(`
      UPDATE transactions
      SET commitment_date = CASE
        WHEN tx_date IS NOT NULL AND tx_date != '' THEN tx_date
        ELSE substr(created_at, 1, 10)
      END
      WHERE status = 'committed' AND (commitment_date IS NULL OR commitment_date = '');
    `);
  }

  const defaults: [string, string][] = [
    ['alert_days_before_close', '30'],
    ['organization_name', 'สำนักงานสาธารณสุขจังหวัดนนทบุรี (กลุ่มงานคุ้มครองผู้บริโภคฯ)'],
    ['browser_notifications', 'true'],
    ['simulated_date', ''],
    ['auth_session_secret', generateSessionSecret()],
  ];

  const stmt = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of defaults) {
    stmt.run(k, v);
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR IGNORE INTO staff_users (username, display_name, role, password_hash, created_at, updated_at)
     VALUES ('admin', 'ผู้ดูแลระบบ (เจ้าหน้าที่ คบส.)', 'admin', ?, ?, ?)`
  ).run(DEFAULT_ADMIN_HASH, now, now);
}

export function getSessionSecret(): string {
  if (process.env.AUTH_SESSION_SECRET) return process.env.AUTH_SESSION_SECRET;
  const row = db.prepare("SELECT value FROM settings WHERE key = 'auth_session_secret'").get() as
    | { value: string }
    | undefined;
  if (row?.value) return row.value;
  const fresh = generateSessionSecret();
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('auth_session_secret', ?)").run(fresh);
  return fresh;
}

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    alert_days_before_close: Math.max(1, parseInt(map.get('alert_days_before_close') || '30', 10) || 30),
    organization_name:
      map.get('organization_name') || 'สำนักงานสาธารณสุขจังหวัดนนทบุรี (กลุ่มงานคุ้มครองผู้บริโภคฯ)',
    browser_notifications: (map.get('browser_notifications') ?? 'true') === 'true',
    simulated_date: map.get('simulated_date') || '',
  };
}

export function getEffectiveToday(): string {
  const settings = getSettings();
  if (settings.simulated_date && /^\d{4}-\d{2}-\d{2}$/.test(settings.simulated_date)) {
    return settings.simulated_date;
  }
  // Local Thailand time (UTC+7) YYYY-MM-DD
  const now = new Date();
  const thTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return thTime.toISOString().slice(0, 10);
}
