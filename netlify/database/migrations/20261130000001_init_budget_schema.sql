-- Initial PostgreSQL schema for Budget Control & Deduction System (ระบบบัญชีคุมยอดและตัดงบประมาณ)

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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  fiscal_year_be INTEGER NOT NULL REFERENCES fiscal_years(year_be) ON DELETE CASCADE,
  code TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  plan_group TEXT NOT NULL DEFAULT '',
  agency TEXT NOT NULL DEFAULT 'สำนักงานคณะกรรมการอาหารและยา',
  fund_source TEXT NOT NULL DEFAULT 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
  deduction_mode TEXT NOT NULL DEFAULT 'ตัดเอง',
  planned_budget DOUBLE PRECISION NOT NULL DEFAULT 0,
  allocated_budget DOUBLE PRECISION NOT NULL DEFAULT 0,
  allocation_status TEXT NOT NULL DEFAULT 'allocated',
  allocation_note TEXT NOT NULL DEFAULT '',
  installment1_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  installment1_doc TEXT NOT NULL DEFAULT '',
  installment2_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  installment2_doc TEXT NOT NULL DEFAULT '',
  installment3_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  installment3_doc TEXT NOT NULL DEFAULT '',
  close_date TEXT NOT NULL,
  alert_days_before INTEGER DEFAULT NULL,
  project_status TEXT NOT NULL DEFAULT 'active',
  closed_at TIMESTAMPTZ DEFAULT NULL,
  is_recurring BOOLEAN NOT NULL DEFAULT TRUE,
  parent_project_id INTEGER DEFAULT NULL,
  carryover_type TEXT NOT NULL DEFAULT 'new',
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sub_allocations (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  allocated_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS transactions (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  sub_allocation_id INTEGER DEFAULT NULL REFERENCES sub_allocations(id) ON DELETE SET NULL,
  seq_no INTEGER NOT NULL DEFAULT 1,
  approval_doc TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  committed_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  disbursement_doc TEXT NOT NULL DEFAULT '',
  tx_date TEXT NOT NULL DEFAULT '',
  month_label TEXT NOT NULL DEFAULT '',
  disbursed_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'disbursed',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS revision_logs (
  id SERIAL PRIMARY KEY,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  previous_budget DOUBLE PRECISION NOT NULL DEFAULT 0,
  new_budget DOUBLE PRECISION NOT NULL DEFAULT 0,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_fy ON projects(fiscal_year_be);
CREATE INDEX IF NOT EXISTS idx_tx_project ON transactions(project_id);
CREATE INDEX IF NOT EXISTS idx_sub_project ON sub_allocations(project_id);
CREATE INDEX IF NOT EXISTS idx_rev_project ON revision_logs(project_id);

INSERT INTO settings (key, value) VALUES
  ('alert_days_before_close', '30'),
  ('organization_name', 'สำนักงานสาธารณสุขจังหวัดนนทบุรี (กลุ่มงานคุ้มครองผู้บริโภคฯ)'),
  ('browser_notifications', 'true'),
  ('simulated_date', '')
ON CONFLICT (key) DO NOTHING;
