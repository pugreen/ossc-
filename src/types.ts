export interface StaffUser {
  id: number;
  username: string;
  display_name: string;
  role: 'admin' | 'staff';
  created_at?: string;
}

export interface AppSettings {
  alert_days_before_close: number;
  organization_name: string;
  browser_notifications: boolean;
  simulated_date: string; // '' = real today, 'YYYY-MM-DD' = simulated
}

export interface FiscalYearSummary {
  year_be: number;
  start_date: string;
  end_date: string;
  status: 'active' | 'closed';
  notes: string;
  project_count: number;
  active_project_count: number;
  closed_project_count: number;
  total_planned: number;
  total_allocated: number;
  total_pending_allocation: number;
  total_committed: number;
  total_disbursed: number;
  total_remaining: number;
  disbursement_pct: number;
  alert_count: number;
  overdue_count: number;
}

export interface SubAllocation {
  id: number;
  project_id: number;
  name: string;
  allocated_amount: number;
  notes: string;
  sort_order: number;
  committed_total?: number;
  disbursed_total?: number;
  remaining?: number;
}

export type TransactionStatus = 'disbursed' | 'committed' | 'planned';

export interface Transaction {
  id: number;
  project_id: number;
  sub_allocation_id: number | null;
  sub_allocation_name?: string | null;
  seq_no: number;
  approval_doc: string;
  description: string;
  committed_amount: number;
  is_unknown_amount: boolean;
  commitment_date: string;
  disbursement_doc: string;
  tx_date: string;
  month_label: string;
  disbursed_amount: number;
  status: TransactionStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  // Computed running values
  running_disbursed?: number;
  running_remaining?: number;
  sub_running_remaining?: number | null;
}

export type DisbursementAlertLevel = 'overdue' | 'urgent' | 'warning' | 'tracking';

export interface DisbursementAlertItem {
  transaction_id: number;
  project_id: number;
  fiscal_year_be: number;
  project_code: string;
  project_name: string;
  agency: string;
  sub_allocation_name: string | null;
  approval_doc: string;
  description: string;
  committed_amount: number;
  disbursed_amount: number;
  pending_amount: number;
  is_unknown_amount: boolean;
  commitment_date: string;
  due_date: string;
  days_elapsed: number;
  days_remaining: number;
  alert_level: DisbursementAlertLevel;
  alert_message: string;
  notes: string;
}

export interface DisbursementAlertsSummary {
  effective_today: string;
  window_days: number;
  items: DisbursementAlertItem[];
  overdue_count: number;
  urgent_count: number;
  warning_count: number;
  tracking_count: number;
  unknown_amount_count: number;
  total_pending_amount: number;
}

export interface RevisionLog {
  id: number;
  project_id: number;
  action: string;
  previous_budget: number;
  new_budget: number;
  detail: string;
  created_at: string;
}

export type AlertLevel = 'none' | 'upcoming' | 'warning' | 'urgent' | 'overdue' | 'closed';

export interface ProjectAlertInfo {
  level: AlertLevel;
  days_remaining: number;
  alert_start_date: string;
  close_date: string;
  alert_days_threshold: number;
  message: string;
}

export interface Project {
  id: number;
  fiscal_year_be: number;
  code: string;
  name: string;
  plan_group: string;
  agency: string;
  fund_source: string;
  deduction_mode: string;
  planned_budget: number;
  allocated_budget: number;
  allocation_status: 'allocated' | 'pending';
  allocation_note: string;
  installment1_amount: number;
  installment1_doc: string;
  installment2_amount: number;
  installment2_doc: string;
  installment3_amount: number;
  installment3_doc: string;
  close_date: string;
  alert_days_before: number | null;
  project_status: 'active' | 'closed';
  closed_at: string | null;
  is_recurring: boolean;
  parent_project_id: number | null;
  carryover_type: 'new' | 'same' | 'modified';
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  // Aggregated totals
  total_committed: number;
  total_disbursed: number;
  total_unpaid_committed: number;
  remaining_budget: number;
  available_after_committed: number;
  disbursement_pct: number;
  transaction_count: number;
  sub_allocation_count: number;
  alert: ProjectAlertInfo;
}

export interface ProjectDetail extends Project {
  sub_allocations: SubAllocation[];
  transactions: Transaction[];
  revision_logs: RevisionLog[];
  monthly_summary: { month_key: string; month_label: string; amount: number; count: number }[];
}

export interface DashboardData {
  fiscal_year: FiscalYearSummary | null;
  effective_today: string;
  settings: AppSettings;
  projects: Project[];
  monthly_series: {
    month_index: number;
    month_short: string;
    month_full: string;
    fiscal_ym: string;
    disbursed: number;
    is_alert_month: boolean;
    is_close_month: boolean;
  }[];
  agency_breakdown: {
    agency: string;
    allocated: number;
    disbursed: number;
    remaining: number;
    count: number;
  }[];
  all_alerts: {
    overdue: Project[];
    warning_1m: Project[];
    upcoming: Project[];
    total_active_alerts: number;
    at_risk_budget: number;
  };
  disbursement_alerts: DisbursementAlertsSummary;
}

export interface RolloverItemPayload {
  source_project_id?: number;
  mode: 'same' | 'modified' | 'drop' | 'new';
  name: string;
  agency: string;
  plan_group: string;
  fund_source: string;
  deduction_mode: string;
  planned_budget: number;
  allocated_budget: number;
  allocation_status: 'allocated' | 'pending';
  allocation_note: string;
  close_date?: string;
  is_recurring: boolean;
  notes: string;
  copy_sub_allocations: boolean;
  sub_allocations?: { name: string; allocated_amount: number; notes?: string }[];
}

export interface ExcelImportPreviewProject {
  sheet_name: string;
  fiscal_year_be: number;
  name: string;
  agency: string;
  plan_group: string;
  fund_source: string;
  deduction_mode: string;
  planned_budget: number;
  allocated_budget: number;
  allocation_status: 'allocated' | 'pending';
  allocation_note: string;
  installment1_amount: number;
  installment2_amount: number;
  installment3_amount: number;
  notes: string;
  transactions: {
    approval_doc: string;
    description: string;
    committed_amount: number;
    disbursement_doc: string;
    month_label: string;
    tx_date: string;
    disbursed_amount: number;
    status: TransactionStatus;
    sub_allocation_name?: string;
    sub_allocation_budget?: number;
  }[];
}
