-- Add staff_users authentication table (default admin account) and clear all FY 2570 data

CREATE TABLE IF NOT EXISTS staff_users (
  id SERIAL PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff',
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO staff_users (username, display_name, role, password_hash)
VALUES (
  'admin',
  'ผู้ดูแลระบบ (เจ้าหน้าที่ คบส.)',
  'admin',
  'scrypt$602264145c5badabd76f9c00e20d4e45$f2937abc151956631f680d9a24b2f639a28fdb5257c061cf6146af9a35fe7a1d8a92acfaa204b2569100e42fd9d895f66ae84d7d3335cd577492e93679fe855a'
)
ON CONFLICT (username) DO NOTHING;

INSERT INTO settings (key, value)
VALUES (
  'auth_session_secret',
  md5(random()::text || clock_timestamp()::text) || md5(random()::text || clock_timestamp()::text)
)
ON CONFLICT (key) DO NOTHING;

-- Clear all FY 2570 data (projects, transactions, sub_allocations, revision_logs cascade automatically)
DELETE FROM fiscal_years WHERE year_be = 2570;
