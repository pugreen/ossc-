import type { Config, Context } from '@netlify/functions';
import { getDatabase } from '@netlify/database';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createDeleteFiscalYearTicket,
  createSessionToken,
  DELETE_COOLDOWN_SECONDS,
  generateSessionSecret,
  hashPassword,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifyDeleteFiscalYearTicket,
  verifyPassword,
  verifySessionToken,
} from '../../server/auth.ts';
import {
  exportFiscalYearWorkbook,
  exportSingleProjectWorkbook,
  parseExcelBuffer,
} from '../../server/excel.ts';
import type {
  AlertLevel,
  AppSettings,
  DisbursementAlertItem,
  DisbursementAlertLevel,
  DisbursementAlertsSummary,
  ExcelImportPreviewProject,
  FiscalYearSummary,
  Project,
  ProjectAlertInfo,
  ProjectDetail,
  RevisionLog,
  RolloverItemPayload,
  SubAllocation,
  Transaction,
} from '../../src/types.ts';

let _db: ReturnType<typeof getDatabase> | null = null;
function getDb() {
  if (!_db) {
    _db = getDatabase();
  }
  return _db;
}

function round2(n: unknown): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function toIsoString(val: unknown): string {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val);
}

function fiscalYearDates(yearBe: number): { startDate: string; endDate: string } {
  const yearCe = yearBe - 543;
  return {
    startDate: `${yearCe - 1}-10-01`,
    endDate: `${yearCe}-09-30`,
  };
}

function parseIsoUtc(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

function diffDays(fromIso: string, toIso: string): number {
  const ms = parseIsoUtc(toIso).getTime() - parseIsoUtc(fromIso).getTime();
  return Math.round(ms / (24 * 60 * 60 * 1000));
}

function addDays(iso: string, days: number): string {
  const dt = parseIsoUtc(iso);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function formatThaiShort(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const months = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  return `${d} ${months[m]} ${y + 543}`;
}

function computeProjectAlert(
  closeDate: string,
  projectStatus: string,
  alertDaysOverride: number | null,
  globalAlertDays: number,
  effectiveToday: string
): ProjectAlertInfo {
  const threshold = alertDaysOverride && alertDaysOverride > 0 ? alertDaysOverride : globalAlertDays;
  const daysRemaining = diffDays(effectiveToday, closeDate);
  const alertStartDate = addDays(closeDate, -threshold);

  if (projectStatus === 'closed') {
    return {
      level: 'closed',
      days_remaining: daysRemaining,
      alert_start_date: alertStartDate,
      close_date: closeDate,
      alert_days_threshold: threshold,
      message: 'ปิดโครงการเรียบร้อยแล้ว',
    };
  }

  let level: AlertLevel = 'none';
  let message = '';

  if (daysRemaining < 0) {
    level = 'overdue';
    message = `เลยกำหนดปิดโครงการ ${Math.abs(daysRemaining)} วัน (ยังไม่ปิดยอด)`;
  } else if (daysRemaining === 0) {
    level = 'urgent';
    message = 'ครบกำหนดปิดโครงการวันนี้!';
  } else if (daysRemaining <= 7) {
    level = 'urgent';
    message = `ด่วนมาก! เหลือ ${daysRemaining} วันก่อนปิดโครงการ`;
  } else if (daysRemaining <= threshold) {
    level = 'warning';
    message = `เตือนล่วงหน้า 1 เดือน: เหลือ ${daysRemaining} วันก่อนปิดโครงการ`;
  } else if (daysRemaining <= threshold + 30) {
    level = 'upcoming';
    message = `ใกล้เข้าสู่รอบแจ้งเตือน (เหลือ ${daysRemaining} วัน)`;
  } else {
    level = 'none';
    message = `เริ่มเตือนวันที่ ${formatThaiShort(alertStartDate)} (เหลือ ${daysRemaining} วัน)`;
  }

  return {
    level,
    days_remaining: daysRemaining,
    alert_start_date: alertStartDate,
    close_date: closeDate,
    alert_days_threshold: threshold,
    message,
  };
}

async function getSettings(): Promise<AppSettings> {
  const db = getDb();
  const rows = await db.sql<{ key: string; value: string }>`SELECT key, value FROM settings`;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    alert_days_before_close: Math.max(1, parseInt(map.get('alert_days_before_close') || '30', 10) || 30),
    organization_name:
      map.get('organization_name') || 'สำนักงานสาธารณสุขจังหวัดนนทบุรี (กลุ่มงานคุ้มครองผู้บริโภคฯ)',
    browser_notifications: (map.get('browser_notifications') ?? 'true') === 'true',
    simulated_date: map.get('simulated_date') || '',
  };
}

async function getEffectiveToday(settings?: AppSettings): Promise<string> {
  const s = settings ?? (await getSettings());
  if (s.simulated_date && /^\d{4}-\d{2}-\d{2}$/.test(s.simulated_date)) {
    return s.simulated_date;
  }
  const now = new Date();
  const thTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return thTime.toISOString().slice(0, 10);
}

function mapProjectRow(r: Record<string, unknown>, settings: AppSettings, effectiveToday: string): Project {
  const allocated = round2(r.allocated_budget);
  const committed = round2(r.agg_committed);
  const disbursed = round2(r.agg_disbursed);
  const unpaidCommitted = round2(r.agg_unpaid_committed);
  const remaining = round2(allocated - disbursed);
  const availableAfterCommitted = round2(allocated - disbursed - unpaidCommitted);
  const pct = allocated > 0 ? round2((disbursed / allocated) * 100) : 0;

  return {
    id: Number(r.id),
    fiscal_year_be: Number(r.fiscal_year_be),
    code: String(r.code || ''),
    name: String(r.name),
    plan_group: String(r.plan_group || ''),
    agency: String(r.agency || ''),
    fund_source: String(r.fund_source || ''),
    deduction_mode: String(r.deduction_mode || 'ตัดเอง'),
    planned_budget: round2(r.planned_budget),
    allocated_budget: allocated,
    allocation_status: r.allocation_status === 'pending' ? 'pending' : 'allocated',
    allocation_note: String(r.allocation_note || ''),
    installment1_amount: round2(r.installment1_amount),
    installment1_doc: String(r.installment1_doc || ''),
    installment2_amount: round2(r.installment2_amount),
    installment2_doc: String(r.installment2_doc || ''),
    installment3_amount: round2(r.installment3_amount),
    installment3_doc: String(r.installment3_doc || ''),
    close_date: String(r.close_date),
    alert_days_before: r.alert_days_before != null ? Number(r.alert_days_before) : null,
    project_status: r.project_status === 'closed' ? 'closed' : 'active',
    closed_at: r.closed_at ? toIsoString(r.closed_at) : null,
    is_recurring: Boolean(r.is_recurring),
    parent_project_id: r.parent_project_id != null ? Number(r.parent_project_id) : null,
    carryover_type: (String(r.carryover_type || 'new') as Project['carryover_type']),
    notes: String(r.notes || ''),
    sort_order: Number(r.sort_order || 0),
    created_at: toIsoString(r.created_at),
    updated_at: toIsoString(r.updated_at),
    total_committed: committed,
    total_disbursed: disbursed,
    total_unpaid_committed: unpaidCommitted,
    remaining_budget: remaining,
    available_after_committed: availableAfterCommitted,
    disbursement_pct: pct,
    transaction_count: Number(r.tx_count || 0),
    sub_allocation_count: Number(r.sub_count || 0),
    alert: computeProjectAlert(
      String(r.close_date),
      String(r.project_status),
      r.alert_days_before != null ? Number(r.alert_days_before) : null,
      settings.alert_days_before_close,
      effectiveToday
    ),
  };
}

async function fetchAllEnrichedProjects(filter?: { yearBe?: number; projectId?: number }): Promise<Project[]> {
  const db = getDb();
  const settings = await getSettings();
  const effectiveToday = await getEffectiveToday(settings);

  let rows: Record<string, unknown>[];
  if (filter?.projectId !== undefined) {
    rows = await db.sql<Record<string, unknown>>`
      SELECT
        p.*,
        COALESCE((SELECT SUM(t.committed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_committed,
        COALESCE((SELECT SUM(t.disbursed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_disbursed,
        COALESCE((SELECT SUM(CASE WHEN t.status = 'committed' THEN GREATEST(t.committed_amount - t.disbursed_amount, 0) ELSE 0 END) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_unpaid_committed,
        (SELECT COUNT(*)::int FROM transactions t WHERE t.project_id = p.id) AS tx_count,
        (SELECT COUNT(*)::int FROM sub_allocations s WHERE s.project_id = p.id) AS sub_count
      FROM projects p
      WHERE p.id = ${filter.projectId}
      ORDER BY p.fiscal_year_be DESC, p.sort_order ASC, p.id ASC
    `;
  } else if (filter?.yearBe !== undefined) {
    rows = await db.sql<Record<string, unknown>>`
      SELECT
        p.*,
        COALESCE((SELECT SUM(t.committed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_committed,
        COALESCE((SELECT SUM(t.disbursed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_disbursed,
        COALESCE((SELECT SUM(CASE WHEN t.status = 'committed' THEN GREATEST(t.committed_amount - t.disbursed_amount, 0) ELSE 0 END) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_unpaid_committed,
        (SELECT COUNT(*)::int FROM transactions t WHERE t.project_id = p.id) AS tx_count,
        (SELECT COUNT(*)::int FROM sub_allocations s WHERE s.project_id = p.id) AS sub_count
      FROM projects p
      WHERE p.fiscal_year_be = ${filter.yearBe}
      ORDER BY p.fiscal_year_be DESC, p.sort_order ASC, p.id ASC
    `;
  } else {
    rows = await db.sql<Record<string, unknown>>`
      SELECT
        p.*,
        COALESCE((SELECT SUM(t.committed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_committed,
        COALESCE((SELECT SUM(t.disbursed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_disbursed,
        COALESCE((SELECT SUM(CASE WHEN t.status = 'committed' THEN GREATEST(t.committed_amount - t.disbursed_amount, 0) ELSE 0 END) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_unpaid_committed,
        (SELECT COUNT(*)::int FROM transactions t WHERE t.project_id = p.id) AS tx_count,
        (SELECT COUNT(*)::int FROM sub_allocations s WHERE s.project_id = p.id) AS sub_count
      FROM projects p
      ORDER BY p.fiscal_year_be DESC, p.sort_order ASC, p.id ASC
    `;
  }

  return rows.map((r) => mapProjectRow(r, settings, effectiveToday));
}

async function getProjectDetailById(id: number): Promise<ProjectDetail | null> {
  const list = await fetchAllEnrichedProjects({ projectId: id });
  if (list.length === 0) return null;
  const project = list[0];
  const db = getDb();

  const subRows = await db.sql<Record<string, unknown>>`
    SELECT * FROM sub_allocations WHERE project_id = ${id} ORDER BY sort_order ASC, id ASC
  `;

  const txRows = await db.sql<Record<string, unknown>>`
    SELECT t.*, s.name AS sub_allocation_name
    FROM transactions t
    LEFT JOIN sub_allocations s ON s.id = t.sub_allocation_id
    WHERE t.project_id = ${id}
    ORDER BY t.seq_no ASC, t.id ASC
  `;

  const revRows = await db.sql<Record<string, unknown>>`
    SELECT * FROM revision_logs WHERE project_id = ${id} ORDER BY id DESC
  `;

  const subBudgetMap = new Map<number, number>();
  const subSpentMap = new Map<number, number>();
  const subCommittedMap = new Map<number, number>();

  for (const sr of subRows) {
    const sid = Number(sr.id);
    subBudgetMap.set(sid, round2(sr.allocated_amount));
    subSpentMap.set(sid, 0);
    subCommittedMap.set(sid, 0);
  }

  let runningDisbursed = 0;
  const monthlyMap = new Map<string, { month_key: string; month_label: string; amount: number; count: number }>();

  const transactions: Transaction[] = txRows.map((t, index) => {
    const disbursed = round2(t.disbursed_amount);
    const committed = round2(t.committed_amount);
    runningDisbursed = round2(runningDisbursed + disbursed);
    const runningRemaining = round2(project.allocated_budget - runningDisbursed);

    const subId = t.sub_allocation_id != null ? Number(t.sub_allocation_id) : null;
    let subRunningRemaining: number | null = null;
    if (subId != null && subBudgetMap.has(subId)) {
      const nextSubSpent = round2((subSpentMap.get(subId) ?? 0) + disbursed);
      subSpentMap.set(subId, nextSubSpent);
      subCommittedMap.set(subId, round2((subCommittedMap.get(subId) ?? 0) + committed));
      subRunningRemaining = round2((subBudgetMap.get(subId) ?? 0) - nextSubSpent);
    }

    if (disbursed > 0) {
      const txDate = String(t.tx_date || '');
      const mLabel = String(t.month_label || '');
      const mKey = txDate && /^\d{4}-\d{2}/.test(txDate) ? txDate.slice(0, 7) : mLabel || 'ไม่ระบุเดือน';
      const existing = monthlyMap.get(mKey);
      if (existing) {
        existing.amount = round2(existing.amount + disbursed);
        existing.count += 1;
      } else {
        monthlyMap.set(mKey, {
          month_key: mKey,
          month_label: mLabel || mKey,
          amount: disbursed,
          count: 1,
        });
      }
    }

    return {
      id: Number(t.id),
      project_id: Number(t.project_id),
      sub_allocation_id: subId,
      sub_allocation_name: t.sub_allocation_name ? String(t.sub_allocation_name) : null,
      seq_no: index + 1,
      approval_doc: String(t.approval_doc || ''),
      description: String(t.description),
      committed_amount: committed,
      is_unknown_amount: Boolean(t.is_unknown_amount),
      commitment_date: String(t.commitment_date || ''),
      disbursement_doc: String(t.disbursement_doc || ''),
      tx_date: String(t.tx_date || ''),
      month_label: String(t.month_label || ''),
      disbursed_amount: disbursed,
      status: String(t.status || 'disbursed') as Transaction['status'],
      notes: String(t.notes || ''),
      created_at: toIsoString(t.created_at),
      updated_at: toIsoString(t.updated_at),
      running_disbursed: runningDisbursed,
      running_remaining: runningRemaining,
      sub_running_remaining: subRunningRemaining,
    };
  });

  const sub_allocations: SubAllocation[] = subRows.map((sr) => {
    const sid = Number(sr.id);
    const alloc = round2(sr.allocated_amount);
    const spent = round2(subSpentMap.get(sid) ?? 0);
    return {
      id: sid,
      project_id: Number(sr.project_id),
      name: String(sr.name),
      allocated_amount: alloc,
      notes: String(sr.notes || ''),
      sort_order: Number(sr.sort_order || 0),
      committed_total: round2(subCommittedMap.get(sid) ?? 0),
      disbursed_total: spent,
      remaining: round2(alloc - spent),
    };
  });

  const revision_logs: RevisionLog[] = revRows.map((l) => ({
    id: Number(l.id),
    project_id: Number(l.project_id),
    action: String(l.action),
    previous_budget: round2(l.previous_budget),
    new_budget: round2(l.new_budget),
    detail: String(l.detail),
    created_at: toIsoString(l.created_at),
  }));

  const monthly_summary = Array.from(monthlyMap.values()).sort((a, b) => a.month_key.localeCompare(b.month_key));

  return {
    ...project,
    sub_allocations,
    transactions,
    revision_logs,
    monthly_summary,
  };
}

async function getFiscalYearSummaries(allProjectsCache?: Project[]): Promise<FiscalYearSummary[]> {
  const db = getDb();
  const fys = await db.sql<Record<string, unknown>>`SELECT * FROM fiscal_years ORDER BY year_be DESC`;
  const allProjects = allProjectsCache ?? (await fetchAllEnrichedProjects());

  return fys.map((fy) => {
    const yearBe = Number(fy.year_be);
    const list = allProjects.filter((p) => p.fiscal_year_be === yearBe);
    const totalPlanned = round2(list.reduce((s, p) => s + p.planned_budget, 0));
    const totalAllocated = round2(list.reduce((s, p) => s + p.allocated_budget, 0));
    const totalPending = round2(
      list.filter((p) => p.allocation_status === 'pending').reduce((s, p) => s + p.allocated_budget, 0)
    );
    const totalCommitted = round2(list.reduce((s, p) => s + p.total_committed, 0));
    const totalDisbursed = round2(list.reduce((s, p) => s + p.total_disbursed, 0));
    const totalRemaining = round2(totalAllocated - totalDisbursed);
    const alertCount = list.filter((p) => p.alert.level === 'warning' || p.alert.level === 'urgent').length;
    const overdueCount = list.filter((p) => p.alert.level === 'overdue').length;

    return {
      year_be: yearBe,
      start_date: String(fy.start_date),
      end_date: String(fy.end_date),
      status: fy.status === 'closed' ? 'closed' : 'active',
      notes: String(fy.notes || ''),
      project_count: list.length,
      active_project_count: list.filter((p) => p.project_status === 'active').length,
      closed_project_count: list.filter((p) => p.project_status === 'closed').length,
      total_planned: totalPlanned,
      total_allocated: totalAllocated,
      total_pending_allocation: totalPending,
      total_committed: totalCommitted,
      total_disbursed: totalDisbursed,
      total_remaining: totalRemaining,
      disbursement_pct: totalAllocated > 0 ? round2((totalDisbursed / totalAllocated) * 100) : 0,
      alert_count: alertCount,
      overdue_count: overdueCount,
    };
  });
}

async function getDisbursementAlerts(effectiveTodayOverride?: string): Promise<DisbursementAlertsSummary> {
  const db = getDb();
  const effectiveToday = effectiveTodayOverride ?? (await getEffectiveToday());
  const windowDays = 30;
  const rows = await db.sql<Record<string, unknown>>`
    SELECT
      t.*,
      p.fiscal_year_be,
      p.code AS project_code,
      p.name AS project_name,
      p.agency AS project_agency,
      s.name AS sub_allocation_name
    FROM transactions t
    JOIN projects p ON p.id = t.project_id
    LEFT JOIN sub_allocations s ON s.id = t.sub_allocation_id
    WHERE t.status = 'committed' AND p.project_status = 'active'
    ORDER BY t.id ASC
  `;

  const items: DisbursementAlertItem[] = rows.map((r) => {
    const rawDate =
      String(r.commitment_date || '').trim() ||
      String(r.tx_date || '').trim() ||
      toIsoString(r.created_at).slice(0, 10) ||
      effectiveToday;
    const commitmentDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : effectiveToday;
    const dueDate = addDays(commitmentDate, windowDays);
    const daysElapsed = diffDays(commitmentDate, effectiveToday);
    const daysRemaining = diffDays(effectiveToday, dueDate);
    const isUnknown = Boolean(r.is_unknown_amount);
    const committedAmt = isUnknown ? 0 : round2(r.committed_amount);
    const disbursedAmt = round2(r.disbursed_amount);
    const pendingAmt = isUnknown ? 0 : round2(Math.max(0, committedAmt - disbursedAmt));

    let alertLevel: DisbursementAlertLevel = 'tracking';
    let alertMessage = '';
    if (daysRemaining < 0) {
      alertLevel = 'overdue';
      alertMessage = `เกินกำหนด 30 วันแล้ว (เลยมา ${Math.abs(daysRemaining)} วัน)`;
    } else if (daysRemaining === 0) {
      alertLevel = 'urgent';
      alertMessage = 'ครบกำหนด 30 วันในการเบิกเงินวันนี้!';
    } else if (daysRemaining <= 7) {
      alertLevel = 'urgent';
      alertMessage = `ด่วน! เหลือ ${daysRemaining} วันจะครบ 30 วัน`;
    } else if (daysRemaining <= 15) {
      alertLevel = 'warning';
      alertMessage = `ใกล้ครบกำหนด 30 วัน (เหลือ ${daysRemaining} วัน)`;
    } else {
      alertLevel = 'tracking';
      alertMessage = `ก่อหนี้มาแล้ว ${Math.max(0, daysElapsed)} วัน (เหลืออีก ${daysRemaining} วัน)`;
    }

    return {
      transaction_id: Number(r.id),
      project_id: Number(r.project_id),
      fiscal_year_be: Number(r.fiscal_year_be),
      project_code: String(r.project_code || ''),
      project_name: String(r.project_name || ''),
      agency: String(r.project_agency || ''),
      sub_allocation_name: r.sub_allocation_name ? String(r.sub_allocation_name) : null,
      approval_doc: String(r.approval_doc || ''),
      description: String(r.description || ''),
      committed_amount: committedAmt,
      disbursed_amount: disbursedAmt,
      pending_amount: pendingAmt,
      is_unknown_amount: isUnknown,
      commitment_date: commitmentDate,
      due_date: dueDate,
      days_elapsed: daysElapsed,
      days_remaining: daysRemaining,
      alert_level: alertLevel,
      alert_message: alertMessage,
      notes: String(r.notes || ''),
    };
  });

  items.sort((a, b) => a.days_remaining - b.days_remaining);

  return {
    effective_today: effectiveToday,
    window_days: windowDays,
    items,
    overdue_count: items.filter((i) => i.alert_level === 'overdue').length,
    urgent_count: items.filter((i) => i.alert_level === 'urgent').length,
    warning_count: items.filter((i) => i.alert_level === 'warning').length,
    tracking_count: items.filter((i) => i.alert_level === 'tracking').length,
    unknown_amount_count: items.filter((i) => i.is_unknown_amount).length,
    total_pending_amount: round2(items.reduce((s, i) => s + i.pending_amount, 0)),
  };
}

async function getSessionSecret(): Promise<string> {
  const envSecret =
    typeof Netlify !== 'undefined' && Netlify.env?.get ? Netlify.env.get('AUTH_SESSION_SECRET') : undefined;
  if (envSecret) return envSecret;
  const db = getDb();
  const rows = await db.sql<{ value: string }>`SELECT value FROM settings WHERE key = 'auth_session_secret'`;
  if (rows[0]?.value) return rows[0].value;
  const fresh = generateSessionSecret();
  await db.sql`
    INSERT INTO settings (key, value) VALUES ('auth_session_secret', ${fresh})
    ON CONFLICT (key) DO NOTHING
  `;
  const [again] = await db.sql<{ value: string }>`SELECT value FROM settings WHERE key = 'auth_session_secret'`;
  return again?.value || fresh;
}

function jsonErr(message: string, status = 400): Response {
  return Response.json({ error: message }, { status });
}

export default async (req: Request, _context: Context): Promise<Response> => {
  try {
    const url = new URL(req.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';
    const method = req.method.toUpperCase();
    const db = getDb();
    const isHttps = url.protocol === 'https:' || req.headers.get('x-forwarded-proto') === 'https';

    // ==================== AUTH PUBLIC ROUTES ====================
    if (pathname === '/api/auth/me' && method === 'GET') {
      const secret = await getSessionSecret();
      const token = parseCookieHeader(req.headers.get('cookie'), SESSION_COOKIE_NAME);
      const sess = verifySessionToken(token, secret);
      if (!sess) return Response.json({ authenticated: false, user: null });
      const rows = await db.sql<Record<string, unknown>>`
        SELECT id, username, display_name, role, created_at FROM staff_users WHERE id = ${sess.uid}
      `;
      if (rows.length === 0) return Response.json({ authenticated: false, user: null });
      const r = rows[0];
      return Response.json({
        authenticated: true,
        user: {
          id: Number(r.id),
          username: String(r.username),
          display_name: String(r.display_name),
          role: r.role === 'admin' ? 'admin' : 'staff',
          created_at: toIsoString(r.created_at),
        },
      });
    }

    if (pathname === '/api/auth/login' && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as { username?: string; password?: string };
      const username = String(body.username || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!username || !password) {
        return jsonErr('กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน', 400);
      }
      const rows = await db.sql<Record<string, unknown>>`
        SELECT id, username, display_name, role, password_hash, created_at
        FROM staff_users WHERE LOWER(username) = ${username}
      `;
      const u = rows[0];
      if (!u || !verifyPassword(password, String(u.password_hash || ''))) {
        return jsonErr('ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง', 401);
      }
      const staffUser = {
        id: Number(u.id),
        username: String(u.username),
        display_name: String(u.display_name),
        role: (u.role === 'admin' ? 'admin' : 'staff') as 'admin' | 'staff',
        created_at: toIsoString(u.created_at),
      };
      const secret = await getSessionSecret();
      const token = createSessionToken(
        { uid: staffUser.id, username: staffUser.username, display_name: staffUser.display_name, role: staffUser.role },
        secret
      );
      return new Response(JSON.stringify({ authenticated: true, user: staffUser }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': buildSessionCookie(token, isHttps),
        },
      });
    }

    if (pathname === '/api/auth/logout' && method === 'POST') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': buildClearSessionCookie(isHttps),
        },
      });
    }

    // ==================== REQUIRE STAFF SESSION ====================
    const sessionSecret = await getSessionSecret();
    const sessionToken = parseCookieHeader(req.headers.get('cookie'), SESSION_COOKIE_NAME);
    const session = verifySessionToken(sessionToken, sessionSecret);
    if (!session) {
      return jsonErr('กรุณาเข้าสู่ระบบเจ้าหน้าที่ก่อนใช้งาน', 401);
    }

    // ==================== AUTH PROTECTED STAFF ROUTES ====================
    if (pathname === '/api/auth/change-password' && method === 'POST') {
      const body = (await req.json()) as { current_password?: string; new_password?: string };
      const currentPassword = String(body.current_password || '');
      const newPassword = String(body.new_password || '');
      if (!currentPassword || newPassword.length < 6) {
        return jsonErr('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร', 400);
      }
      const rows = await db.sql<{ id: number; password_hash: string }>`
        SELECT id, password_hash FROM staff_users WHERE id = ${session.uid}
      `;
      if (!rows[0] || !verifyPassword(currentPassword, rows[0].password_hash)) {
        return jsonErr('รหัสผ่านเดิมไม่ถูกต้อง', 400);
      }
      await db.sql`
        UPDATE staff_users SET password_hash = ${hashPassword(newPassword)}, updated_at = NOW() WHERE id = ${session.uid}
      `;
      return Response.json({ ok: true });
    }

    if (pathname === '/api/auth/users') {
      if (method === 'GET') {
        const rows = await db.sql<Record<string, unknown>>`
          SELECT id, username, display_name, role, created_at FROM staff_users ORDER BY id ASC
        `;
        return Response.json({
          users: rows.map((r) => ({
            id: Number(r.id),
            username: String(r.username),
            display_name: String(r.display_name),
            role: r.role === 'admin' ? 'admin' : 'staff',
            created_at: toIsoString(r.created_at),
          })),
        });
      }
      if (method === 'POST') {
        if (session.role !== 'admin') {
          return jsonErr('เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่เพิ่มบัญชีเจ้าหน้าที่ได้', 403);
        }
        const body = (await req.json()) as { username?: string; display_name?: string; password?: string; role?: string };
        const username = String(body.username || '').trim().toLowerCase();
        const displayName = String(body.display_name || '').trim() || username;
        const password = String(body.password || '');
        const role = body.role === 'admin' ? 'admin' : 'staff';
        if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
          return jsonErr('ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษ/ตัวเลข 3-32 ตัวอักษร', 400);
        }
        if (password.length < 6) {
          return jsonErr('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร', 400);
        }
        const exists = await db.sql`SELECT id FROM staff_users WHERE LOWER(username) = ${username}`;
        if (exists.length > 0) {
          return jsonErr(`มีชื่อผู้ใช้ "${username}" อยู่ในระบบแล้ว`, 409);
        }
        await db.sql`
          INSERT INTO staff_users (username, display_name, role, password_hash)
          VALUES (${username}, ${displayName}, ${role}, ${hashPassword(password)})
        `;
        const rows = await db.sql<Record<string, unknown>>`
          SELECT id, username, display_name, role, created_at FROM staff_users ORDER BY id ASC
        `;
        return Response.json(
          {
            users: rows.map((r) => ({
              id: Number(r.id),
              username: String(r.username),
              display_name: String(r.display_name),
              role: r.role === 'admin' ? 'admin' : 'staff',
              created_at: toIsoString(r.created_at),
            })),
          },
          { status: 201 }
        );
      }
    }

    const delStaffMatch = pathname.match(/^\/api\/auth\/users\/(\d+)$/);
    if (delStaffMatch && method === 'DELETE') {
      if (session.role !== 'admin') {
        return jsonErr('เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่ลบบัญชีเจ้าหน้าที่ได้', 403);
      }
      const targetId = parseInt(delStaffMatch[1], 10);
      if (targetId === session.uid) {
        return jsonErr('ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้', 400);
      }
      const [target] = await db.sql<{ username: string }>`SELECT username FROM staff_users WHERE id = ${targetId}`;
      if (!target) return jsonErr('ไม่พบบัญชีเจ้าหน้าที่', 404);
      if (target.username === 'admin') {
        return jsonErr('ไม่สามารถลบบัญชี admin หลักได้', 400);
      }
      await db.sql`DELETE FROM staff_users WHERE id = ${targetId}`;
      const rows = await db.sql<Record<string, unknown>>`
        SELECT id, username, display_name, role, created_at FROM staff_users ORDER BY id ASC
      `;
      return Response.json({
        users: rows.map((r) => ({
          id: Number(r.id),
          username: String(r.username),
          display_name: String(r.display_name),
          role: r.role === 'admin' ? 'admin' : 'staff',
          created_at: toIsoString(r.created_at),
        })),
      });
    }

    // ==================== SETTINGS ====================
    if (pathname === '/api/settings') {
      if (method === 'GET') {
        const settings = await getSettings();
        return Response.json({ settings, effective_today: await getEffectiveToday(settings) });
      }
      if (method === 'PUT') {
        const body = (await req.json()) as Partial<AppSettings>;
        const upsert = async (k: string, v: string) => {
          await db.sql`
            INSERT INTO settings (key, value) VALUES (${k}, ${v})
            ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value
          `;
        };
        if (body.alert_days_before_close !== undefined) {
          const num = Math.min(180, Math.max(1, parseInt(String(body.alert_days_before_close), 10) || 30));
          await upsert('alert_days_before_close', String(num));
        }
        if (body.organization_name !== undefined) {
          await upsert('organization_name', String(body.organization_name).trim());
        }
        if (body.browser_notifications !== undefined) {
          await upsert('browser_notifications', body.browser_notifications ? 'true' : 'false');
        }
        if (body.simulated_date !== undefined) {
          const val = String(body.simulated_date || '').trim();
          await upsert('simulated_date', /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : '');
        }
        const settings = await getSettings();
        return Response.json({ settings, effective_today: await getEffectiveToday(settings) });
      }
    }

    // ==================== DASHBOARD ====================
    if (pathname === '/api/dashboard' && method === 'GET') {
      const settings = await getSettings();
      const effectiveToday = await getEffectiveToday(settings);
      const allProjects = await fetchAllEnrichedProjects();
      const fys = await getFiscalYearSummaries(allProjects);

      const reqYear = url.searchParams.get('year') ? parseInt(url.searchParams.get('year')!, 10) : null;
      const selectedFy =
        (reqYear ? fys.find((f) => f.year_be === reqYear) : null) ||
        fys.find((f) => f.year_be === 2569) ||
        fys[0] ||
        null;

      const projects = selectedFy ? allProjects.filter((p) => p.fiscal_year_be === selectedFy.year_be) : [];

      const yearBe = selectedFy ? selectedFy.year_be : 2569;
      const yearCe = yearBe - 543;
      const fiscalMonths = [
        { m: 10, y: yearCe - 1, short: 'ต.ค.', full: 'ตุลาคม' },
        { m: 11, y: yearCe - 1, short: 'พ.ย.', full: 'พฤศจิกายน' },
        { m: 12, y: yearCe - 1, short: 'ธ.ค.', full: 'ธันวาคม' },
        { m: 1, y: yearCe, short: 'ม.ค.', full: 'มกราคม' },
        { m: 2, y: yearCe, short: 'ก.พ.', full: 'กุมภาพันธ์' },
        { m: 3, y: yearCe, short: 'มี.ค.', full: 'มีนาคม' },
        { m: 4, y: yearCe, short: 'เม.ย.', full: 'เมษายน' },
        { m: 5, y: yearCe, short: 'พ.ค.', full: 'พฤษภาคม' },
        { m: 6, y: yearCe, short: 'มิ.ย.', full: 'มิถุนายน' },
        { m: 7, y: yearCe, short: 'ก.ค.', full: 'กรกฎาคม' },
        { m: 8, y: yearCe, short: 'ส.ค.', full: 'สิงหาคม' },
        { m: 9, y: yearCe, short: 'ก.ย.', full: 'กันยายน' },
      ];

      const txRows = selectedFy
        ? await db.sql<{ tx_date: string; disbursed_amount: number }>`
            SELECT t.tx_date, t.disbursed_amount
            FROM transactions t
            JOIN projects p ON p.id = t.project_id
            WHERE p.fiscal_year_be = ${selectedFy.year_be} AND t.disbursed_amount > 0
          `
        : [];

      const ymTotals = new Map<string, number>();
      for (const tx of txRows) {
        if (tx.tx_date && /^\d{4}-\d{2}/.test(tx.tx_date)) {
          const ym = tx.tx_date.slice(0, 7);
          ymTotals.set(ym, round2((ymTotals.get(ym) ?? 0) + Number(tx.disbursed_amount)));
        }
      }

      const monthly_series = fiscalMonths.map((fm, idx) => {
        const ym = `${fm.y}-${String(fm.m).padStart(2, '0')}`;
        return {
          month_index: idx + 1,
          month_short: `${fm.short} ${String(fm.y + 543).slice(-2)}`,
          month_full: `${fm.full} ${fm.y + 543}`,
          fiscal_ym: ym,
          disbursed: round2(ymTotals.get(ym) ?? 0),
          is_alert_month: fm.m === 8 || fm.m === 9,
          is_close_month: fm.m === 9,
        };
      });

      const agencyMap = new Map<string, { agency: string; allocated: number; disbursed: number; remaining: number; count: number }>();
      for (const p of projects) {
        const cur = agencyMap.get(p.agency) || {
          agency: p.agency,
          allocated: 0,
          disbursed: 0,
          remaining: 0,
          count: 0,
        };
        cur.allocated = round2(cur.allocated + p.allocated_budget);
        cur.disbursed = round2(cur.disbursed + p.total_disbursed);
        cur.remaining = round2(cur.remaining + p.remaining_budget);
        cur.count += 1;
        agencyMap.set(p.agency, cur);
      }

      const overdue = allProjects.filter((p) => p.alert.level === 'overdue');
      const warning_1m = allProjects.filter((p) => p.alert.level === 'warning' || p.alert.level === 'urgent');
      const upcoming = allProjects.filter((p) => p.alert.level === 'upcoming');
      const atRiskBudget = round2([...overdue, ...warning_1m].reduce((s, p) => s + Math.max(0, p.remaining_budget), 0));

      return Response.json({
        fiscal_year: selectedFy,
        effective_today: effectiveToday,
        settings,
        projects,
        monthly_series,
        agency_breakdown: Array.from(agencyMap.values()),
        all_alerts: {
          overdue,
          warning_1m,
          upcoming,
          total_active_alerts: overdue.length + warning_1m.length,
          at_risk_budget: atRiskBudget,
        },
        disbursement_alerts: await getDisbursementAlerts(effectiveToday),
      });
    }

    // ==================== DISBURSEMENT ALERTS (30 DAYS FROM COMMITMENT) ====================
    if (pathname === '/api/disbursement-alerts' && method === 'GET') {
      return Response.json(await getDisbursementAlerts());
    }

    // ==================== ALERTS ====================
    if (pathname === '/api/alerts' && method === 'GET') {
      const settings = await getSettings();
      const effectiveToday = await getEffectiveToday(settings);
      const allProjects = await fetchAllEnrichedProjects();
      const overdue = allProjects.filter((p) => p.alert.level === 'overdue');
      const warning_1m = allProjects
        .filter((p) => p.alert.level === 'urgent' || p.alert.level === 'warning')
        .sort((a, b) => a.alert.days_remaining - b.alert.days_remaining);
      const upcoming = allProjects
        .filter((p) => p.alert.level === 'upcoming')
        .sort((a, b) => a.alert.days_remaining - b.alert.days_remaining);
      const safe = allProjects
        .filter((p) => p.alert.level === 'none')
        .sort((a, b) => a.alert.days_remaining - b.alert.days_remaining);
      const closed = allProjects.filter((p) => p.alert.level === 'closed');

      return Response.json({
        effective_today: effectiveToday,
        settings,
        overdue,
        warning_1m,
        upcoming,
        safe,
        closed,
        at_risk_budget: round2([...overdue, ...warning_1m].reduce((s, p) => s + Math.max(0, p.remaining_budget), 0)),
      });
    }

    // ==================== FISCAL YEARS ====================
    if (pathname === '/api/fiscal-years') {
      if (method === 'GET') {
        return Response.json({ fiscal_years: await getFiscalYearSummaries() });
      }
      if (method === 'POST') {
        const body = (await req.json()) as { year_be?: number; notes?: string };
        const yearBe = parseInt(String(body.year_be), 10);
        if (!yearBe || yearBe < 2550 || yearBe > 2650) {
          return jsonErr('กรุณาระบุปีงบประมาณ พ.ศ. ที่ถูกต้อง (เช่น 2571)', 400);
        }
        const exists = await db.sql`SELECT year_be FROM fiscal_years WHERE year_be = ${yearBe}`;
        if (exists.length > 0) return jsonErr(`มีปีงบประมาณ ${yearBe} อยู่ในระบบแล้ว`, 409);

        const { startDate, endDate } = fiscalYearDates(yearBe);
        await db.sql`
          INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes)
          VALUES (${yearBe}, ${startDate}, ${endDate}, 'active', ${String(body.notes || '')})
        `;
        return Response.json({ fiscal_years: await getFiscalYearSummaries() }, { status: 201 });
      }
    }

    const fyRolloverMatch = pathname.match(/^\/api\/fiscal-years\/(\d+)\/rollover$/);
    if (fyRolloverMatch && method === 'POST') {
      const targetYearBe = parseInt(fyRolloverMatch[1], 10);
      const { notes = '', items = [] } = (await req.json()) as { notes?: string; items: RolloverItemPayload[] };
      if (!targetYearBe || targetYearBe < 2550 || targetYearBe > 2650) {
        return jsonErr('ปีงบประมาณปลายทางไม่ถูกต้อง', 400);
      }

      const { startDate, endDate } = fiscalYearDates(targetYearBe);
      await db.sql`
        INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes)
        VALUES (${targetYearBe}, ${startDate}, ${endDate}, 'active', ${notes || `สร้างโครงสร้างงบประมาณ ปี ${targetYearBe}`})
        ON CONFLICT (year_be) DO NOTHING
      `;

      const [maxSortRow] = await db.sql<{ m: number }>`
        SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM projects WHERE fiscal_year_be = ${targetYearBe}
      `;
      let sortBase = (maxSortRow?.m ?? 0) + 1;
      let createdCount = 0;

      for (const item of items) {
        if (item.mode === 'drop' || !item.name?.trim()) continue;
        const closeDate = item.close_date && /^\d{4}-\d{2}-\d{2}$/.test(item.close_date) ? item.close_date : endDate;
        const allocated = round2(item.allocated_budget);
        const planned = round2(item.planned_budget || allocated);
        const inst1 = item.allocation_status === 'pending' ? 0 : allocated;

        const codePrefix = item.agency.includes('สบส') || item.agency.includes('สนับสนุน') ? 'DHSS' : 'FDA';
        const shortYr = String(targetYearBe).slice(-2);
        const code = `${codePrefix}-${shortYr}-${String(sortBase).padStart(2, '0')}`;

        const [inserted] = await db.sql<{ id: number }>`
          INSERT INTO projects (
            fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
            planned_budget, allocated_budget, allocation_status, allocation_note,
            installment1_amount, close_date, is_recurring, parent_project_id, carryover_type,
            notes, sort_order
          ) VALUES (
            ${targetYearBe}, ${code}, ${item.name.trim()},
            ${item.plan_group || `แผนงานคบส.จังหวัดนนทบุรี ปี ${targetYearBe}`},
            ${item.agency || 'สำนักงานคณะกรรมการอาหารและยา'},
            ${item.fund_source || 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559'},
            ${item.deduction_mode || 'ตัดเอง'},
            ${planned}, ${allocated},
            ${item.allocation_status === 'pending' ? 'pending' : 'allocated'},
            ${item.allocation_note || ''},
            ${inst1}, ${closeDate}, ${item.is_recurring !== false},
            ${item.source_project_id ?? null},
            ${item.mode === 'same' ? 'same' : item.mode === 'modified' ? 'modified' : 'new'},
            ${item.notes || ''}, ${sortBase++}
          )
          RETURNING id
        `;

        const newProjectId = Number(inserted.id);
        createdCount++;

        const actionLabel =
          item.mode === 'same'
            ? 'ยกยอดคงโครงเดิม'
            : item.mode === 'modified'
              ? 'ยกยอดพร้อมปรับเปลี่ยนโครงสร้าง'
              : 'เพิ่มโครงการใหม่ประจำปี';

        await db.sql`
          INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail)
          VALUES (${newProjectId}, ${actionLabel}, 0, ${allocated}, ${`${actionLabel}เข้าสู่ปีงบประมาณ ${targetYearBe} วงเงิน ${allocated.toLocaleString('th-TH')} บาท`})
        `;

        if (item.sub_allocations && item.sub_allocations.length > 0) {
          let sIdx = 1;
          for (const s of item.sub_allocations) {
            if (!s.name?.trim()) continue;
            await db.sql`
              INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order)
              VALUES (${newProjectId}, ${s.name.trim()}, ${round2(s.allocated_amount)}, ${s.notes || ''}, ${sIdx++})
            `;
          }
        } else if (item.copy_sub_allocations && item.source_project_id) {
          const oldSubs = await db.sql<{ name: string; allocated_amount: number; notes: string; sort_order: number }>`
            SELECT name, allocated_amount, notes, sort_order FROM sub_allocations
            WHERE project_id = ${item.source_project_id} ORDER BY sort_order ASC
          `;
          for (const s of oldSubs) {
            await db.sql`
              INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order)
              VALUES (${newProjectId}, ${s.name}, ${round2(s.allocated_amount)}, ${s.notes || ''}, ${s.sort_order})
            `;
          }
        }
      }

      return Response.json(
        { ok: true, target_year_be: targetYearBe, created_count: createdCount, fiscal_years: await getFiscalYearSummaries() },
        { status: 201 }
      );
    }

    const fyDeleteTicketMatch = pathname.match(/^\/api\/fiscal-years\/(\d+)\/delete-ticket$/);
    if (fyDeleteTicketMatch && method === 'POST') {
      if (session.role !== 'admin') {
        return jsonErr('เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถลบปีงบประมาณได้', 403);
      }
      const yearBe = parseInt(fyDeleteTicketMatch[1], 10);
      const exists = await db.sql`SELECT year_be FROM fiscal_years WHERE year_be = ${yearBe}`;
      if (exists.length === 0) {
        return jsonErr(`ไม่พบปีงบประมาณ ${yearBe}`, 404);
      }
      const { token, payload } = createDeleteFiscalYearTicket(
        yearBe,
        session.uid,
        sessionSecret,
        DELETE_COOLDOWN_SECONDS
      );
      return Response.json({
        delete_ticket: token,
        year_be: yearBe,
        cooldown_seconds: DELETE_COOLDOWN_SECONDS,
        unlock_at: payload.unlock_at,
      });
    }

    const fyIdMatch = pathname.match(/^\/api\/fiscal-years\/(\d+)$/);
    if (fyIdMatch) {
      const yearBe = parseInt(fyIdMatch[1], 10);
      if (method === 'PUT') {
        const body = (await req.json()) as { status?: string; notes?: string };
        await db.sql`
          UPDATE fiscal_years
          SET status = COALESCE(${body.status ?? null}, status),
              notes = COALESCE(${body.notes ?? null}, notes)
          WHERE year_be = ${yearBe}
        `;
        return Response.json({ fiscal_years: await getFiscalYearSummaries() });
      }
      if (method === 'DELETE') {
        if (session.role !== 'admin') {
          return jsonErr('เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถลบปีงบประมาณได้', 403);
        }
        const body = (await req.json().catch(() => ({}))) as { delete_ticket?: string; confirm_phrase?: string };
        const deleteTicket = String(body.delete_ticket || '').trim();
        const confirmPhrase = String(body.confirm_phrase || '').trim();

        if (confirmPhrase !== `ลบปีงบประมาณ ${yearBe}`) {
          return jsonErr(`กรุณาพิมพ์ยืนยัน "ลบปีงบประมาณ ${yearBe}" ให้ถูกต้อง`, 400);
        }

        const verified = verifyDeleteFiscalYearTicket(deleteTicket, sessionSecret);
        if (!verified || verified.year_be !== yearBe || verified.uid !== session.uid) {
          return jsonErr('รหัสยืนยันการลบไม่ถูกต้องหรือหมดอายุ กรุณาเริ่มขั้นตอนยืนยัน 3 รอบใหม่', 400);
        }

        const nowSec = Math.floor(Date.now() / 1000);
        if (nowSec < verified.unlock_at) {
          const remaining = verified.unlock_at - nowSec;
          return jsonErr(`กรุณารอคูลดาวน์ให้ครบ 3 นาทีก่อนลบ (เหลืออีก ${remaining} วินาที)`, 400);
        }

        await db.sql`DELETE FROM fiscal_years WHERE year_be = ${yearBe}`;
        return Response.json({ ok: true, fiscal_years: await getFiscalYearSummaries() });
      }
    }

    // ==================== PROJECTS ====================
    if (pathname === '/api/projects') {
      if (method === 'GET') {
        const yearParam = url.searchParams.get('year');
        let projects = await fetchAllEnrichedProjects(
          yearParam ? { yearBe: parseInt(yearParam, 10) } : undefined
        );

        const agency = url.searchParams.get('agency');
        if (agency) projects = projects.filter((p) => p.agency === agency);

        const search = (url.searchParams.get('search') || '').trim().toLowerCase();
        if (search) {
          projects = projects.filter(
            (p) =>
              p.name.toLowerCase().includes(search) ||
              p.code.toLowerCase().includes(search) ||
              p.agency.toLowerCase().includes(search) ||
              p.plan_group.toLowerCase().includes(search) ||
              p.notes.toLowerCase().includes(search)
          );
        }

        const alertFilter = url.searchParams.get('alert') || '';
        if (alertFilter === 'attention') {
          projects = projects.filter((p) => ['overdue', 'urgent', 'warning'].includes(p.alert.level));
        } else if (alertFilter === 'pending') {
          projects = projects.filter((p) => p.allocation_status === 'pending');
        } else if (alertFilter === 'closed') {
          projects = projects.filter((p) => p.project_status === 'closed');
        }

        return Response.json({ projects });
      }

      if (method === 'POST') {
        const b = (await req.json()) as Record<string, unknown>;
        const yearBe = parseInt(String(b.fiscal_year_be), 10);
        if (!yearBe || !String(b.name || '').trim()) {
          return jsonErr('กรุณาระบุปีงบประมาณและชื่อโครงการ', 400);
        }

        const { startDate, endDate } = fiscalYearDates(yearBe);
        await db.sql`
          INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes)
          VALUES (${yearBe}, ${startDate}, ${endDate}, 'active', '')
          ON CONFLICT (year_be) DO NOTHING
        `;

        const allocated = round2(b.allocated_budget);
        const planned = round2(b.planned_budget ?? allocated);
        const inst1 =
          b.installment1_amount !== undefined
            ? round2(b.installment1_amount)
            : b.allocation_status === 'pending'
              ? 0
              : allocated;
        const closeDate =
          typeof b.close_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.close_date) ? b.close_date : endDate;

        const [maxSortRow] = await db.sql<{ m: number }>`
          SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM projects WHERE fiscal_year_be = ${yearBe}
        `;
        const sortOrder = (maxSortRow?.m ?? 0) + 1;

        const [inserted] = await db.sql<{ id: number }>`
          INSERT INTO projects (
            fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
            planned_budget, allocated_budget, allocation_status, allocation_note,
            installment1_amount, installment1_doc, installment2_amount, installment2_doc,
            installment3_amount, installment3_doc, close_date, alert_days_before,
            is_recurring, notes, sort_order
          ) VALUES (
            ${yearBe}, ${String(b.code || '').trim()}, ${String(b.name).trim()},
            ${String(b.plan_group || '').trim()},
            ${String(b.agency || 'สำนักงานคณะกรรมการอาหารและยา').trim()},
            ${String(b.fund_source || 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559').trim()},
            ${String(b.deduction_mode || 'ตัดเอง').trim()},
            ${planned}, ${allocated},
            ${b.allocation_status === 'pending' ? 'pending' : 'allocated'},
            ${String(b.allocation_note || '').trim()},
            ${inst1}, ${String(b.installment1_doc || '').trim()},
            ${round2(b.installment2_amount || 0)}, ${String(b.installment2_doc || '').trim()},
            ${round2(b.installment3_amount || 0)}, ${String(b.installment3_doc || '').trim()},
            ${closeDate},
            ${b.alert_days_before ? parseInt(String(b.alert_days_before), 10) : null},
            ${b.is_recurring !== false},
            ${String(b.notes || '').trim()}, ${sortOrder}
          )
          RETURNING id
        `;

        const projectId = Number(inserted.id);

        if (Array.isArray(b.sub_allocations)) {
          let idx = 1;
          for (const s of b.sub_allocations as { name: string; allocated_amount: number; notes?: string }[]) {
            if (s.name?.trim()) {
              await db.sql`
                INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order)
                VALUES (${projectId}, ${s.name.trim()}, ${round2(s.allocated_amount)}, ${s.notes || ''}, ${idx++})
              `;
            }
          }
        }

        await db.sql`
          INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail)
          VALUES (${projectId}, 'สร้างโครงการใหม่', 0, ${allocated}, ${`สร้างบัญชีคุมยอดงบประมาณ วงเงิน ${allocated.toLocaleString('th-TH')} บาท (วันปิดโครงการ ${formatThaiShort(closeDate)})`})
        `;

        return Response.json({ project: await getProjectDetailById(projectId) }, { status: 201 });
      }
    }

    const projCloseMatch = pathname.match(/^\/api\/projects\/(\d+)\/(close|reopen)$/);
    if (projCloseMatch && method === 'POST') {
      const id = parseInt(projCloseMatch[1], 10);
      const action = projCloseMatch[2];
      const existing = await getProjectDetailById(id);
      if (!existing) return jsonErr('ไม่พบข้อมูลโครงการ', 404);

      if (action === 'close') {
        const body = (await req.json().catch(() => ({}))) as { note?: string };
        const note = String(body.note || '').trim();
        await db.sql`UPDATE projects SET project_status = 'closed', closed_at = NOW(), updated_at = NOW() WHERE id = ${id}`;
        await db.sql`
          INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail)
          VALUES (${id}, 'ปิดโครงการ', ${existing.allocated_budget}, ${existing.allocated_budget}, ${`ปิดโครงการ (เบิกจ่ายสะสม ${existing.total_disbursed.toLocaleString('th-TH')} บาท / คงเหลือ ${existing.remaining_budget.toLocaleString('th-TH')} บาท)${note ? ` — ${note}` : ''}`})
        `;
      } else {
        await db.sql`UPDATE projects SET project_status = 'active', closed_at = NULL, updated_at = NOW() WHERE id = ${id}`;
        await db.sql`
          INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail)
          VALUES (${id}, 'เปิดโครงการอีกครั้ง', ${existing.allocated_budget}, ${existing.allocated_budget}, 'เปลี่ยนสถานะกลับเป็นกำลังดำเนินการ')
        `;
      }
      return Response.json({ project: await getProjectDetailById(id) });
    }

    const projTxMatch = pathname.match(/^\/api\/projects\/(\d+)\/transactions$/);
    if (projTxMatch && method === 'POST') {
      const projectId = parseInt(projTxMatch[1], 10);
      const existing = await getProjectDetailById(projectId);
      if (!existing) return jsonErr('ไม่พบข้อมูลโครงการ', 404);

      const b = (await req.json()) as Record<string, unknown>;
      if (!String(b.description || '').trim()) {
        return jsonErr('กรุณาระบุชื่อรายการตัดงบ/เบิกจ่าย', 400);
      }

      const [maxSeqRow] = await db.sql<{ m: number }>`
        SELECT COALESCE(MAX(seq_no), 0)::int AS m FROM transactions WHERE project_id = ${projectId}
      `;
      const nextSeq = (maxSeqRow?.m ?? 0) + 1;

      const status = ['disbursed', 'committed', 'planned'].includes(String(b.status))
        ? String(b.status)
        : 'disbursed';
      const isUnknown = Boolean(b.is_unknown_amount) && status !== 'disbursed';
      const committed = isUnknown ? 0 : round2(b.committed_amount ?? b.disbursed_amount ?? 0);
      const disbursed = isUnknown
        ? 0
        : status === 'disbursed'
          ? round2(b.disbursed_amount ?? committed)
          : round2(b.disbursed_amount ?? 0);

      let monthLabel = String(b.month_label || '').trim();
      const txDate = String(b.tx_date || '').trim();
      const rawCommitDate = String(b.commitment_date || '').trim();
      const commitmentDate =
        rawCommitDate && /^\d{4}-\d{2}-\d{2}$/.test(rawCommitDate)
          ? rawCommitDate
          : status === 'committed'
            ? /^\d{4}-\d{2}-\d{2}$/.test(txDate)
              ? txDate
              : await getEffectiveToday()
            : '';

      if (!monthLabel && /^\d{4}-\d{2}-\d{2}$/.test(txDate || commitmentDate)) {
        const [y, m] = (txDate || commitmentDate).split('-').map(Number);
        const shortMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
        monthLabel = `${shortMonths[m]} ${String(y + 543).slice(-2)}`;
      }

      const subId = b.sub_allocation_id ? parseInt(String(b.sub_allocation_id), 10) : null;

      await db.sql`
        INSERT INTO transactions (
          project_id, sub_allocation_id, seq_no, approval_doc, description,
          committed_amount, is_unknown_amount, commitment_date, disbursement_doc, tx_date, month_label, disbursed_amount,
          status, notes
        ) VALUES (
          ${projectId}, ${subId}, ${nextSeq},
          ${String(b.approval_doc || '').trim()},
          ${String(b.description).trim()},
          ${committed}, ${isUnknown}, ${commitmentDate},
          ${String(b.disbursement_doc || '').trim()},
          ${txDate}, ${monthLabel}, ${disbursed},
          ${status}, ${String(b.notes || '').trim()}
        )
      `;
      await db.sql`UPDATE projects SET updated_at = NOW() WHERE id = ${projectId}`;

      return Response.json({ project: await getProjectDetailById(projectId) }, { status: 201 });
    }

    const projIdMatch = pathname.match(/^\/api\/projects\/(\d+)$/);
    if (projIdMatch) {
      const id = parseInt(projIdMatch[1], 10);
      if (method === 'GET') {
        const detail = await getProjectDetailById(id);
        if (!detail) return jsonErr('ไม่พบข้อมูลโครงการ', 404);
        return Response.json({ project: detail });
      }
      if (method === 'PUT') {
        const existing = await getProjectDetailById(id);
        if (!existing) return jsonErr('ไม่พบข้อมูลโครงการ', 404);

        const b = (await req.json()) as Record<string, unknown>;
        const newAllocated = b.allocated_budget !== undefined ? round2(b.allocated_budget) : existing.allocated_budget;
        const newPlanned = b.planned_budget !== undefined ? round2(b.planned_budget) : existing.planned_budget;
        const newCloseDate =
          typeof b.close_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.close_date)
            ? b.close_date
            : existing.close_date;
        const newAllocStatus =
          b.allocation_status === 'pending'
            ? 'pending'
            : b.allocation_status === 'allocated'
              ? 'allocated'
              : existing.allocation_status;
        const newAlertDays =
          b.alert_days_before === '' || b.alert_days_before === null
            ? null
            : b.alert_days_before !== undefined
              ? parseInt(String(b.alert_days_before), 10)
              : existing.alert_days_before;

        await db.sql`
          UPDATE projects SET
            code = ${b.code !== undefined ? String(b.code).trim() : existing.code},
            name = ${b.name !== undefined ? String(b.name).trim() : existing.name},
            plan_group = ${b.plan_group !== undefined ? String(b.plan_group).trim() : existing.plan_group},
            agency = ${b.agency !== undefined ? String(b.agency).trim() : existing.agency},
            fund_source = ${b.fund_source !== undefined ? String(b.fund_source).trim() : existing.fund_source},
            deduction_mode = ${b.deduction_mode !== undefined ? String(b.deduction_mode).trim() : existing.deduction_mode},
            planned_budget = ${newPlanned},
            allocated_budget = ${newAllocated},
            allocation_status = ${newAllocStatus},
            allocation_note = ${b.allocation_note !== undefined ? String(b.allocation_note).trim() : existing.allocation_note},
            installment1_amount = ${b.installment1_amount !== undefined ? round2(b.installment1_amount) : existing.installment1_amount},
            installment1_doc = ${b.installment1_doc !== undefined ? String(b.installment1_doc).trim() : existing.installment1_doc},
            installment2_amount = ${b.installment2_amount !== undefined ? round2(b.installment2_amount) : existing.installment2_amount},
            installment2_doc = ${b.installment2_doc !== undefined ? String(b.installment2_doc).trim() : existing.installment2_doc},
            installment3_amount = ${b.installment3_amount !== undefined ? round2(b.installment3_amount) : existing.installment3_amount},
            installment3_doc = ${b.installment3_doc !== undefined ? String(b.installment3_doc).trim() : existing.installment3_doc},
            close_date = ${newCloseDate},
            alert_days_before = ${newAlertDays},
            is_recurring = ${b.is_recurring !== undefined ? Boolean(b.is_recurring) : existing.is_recurring},
            notes = ${b.notes !== undefined ? String(b.notes).trim() : existing.notes},
            updated_at = NOW()
          WHERE id = ${id}
        `;

        if (Array.isArray(b.sub_allocations)) {
          const incomingIds = new Set<number>();
          let sIdx = 1;
          for (const s of b.sub_allocations as { id?: number; name: string; allocated_amount: number; notes?: string }[]) {
            if (!s.name?.trim()) continue;
            if (s.id) {
              incomingIds.add(Number(s.id));
              await db.sql`
                UPDATE sub_allocations SET name = ${s.name.trim()}, allocated_amount = ${round2(s.allocated_amount)}, notes = ${s.notes || ''}, sort_order = ${sIdx++}
                WHERE id = ${Number(s.id)} AND project_id = ${id}
              `;
            } else {
              const [ins] = await db.sql<{ id: number }>`
                INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order)
                VALUES (${id}, ${s.name.trim()}, ${round2(s.allocated_amount)}, ${s.notes || ''}, ${sIdx++})
                RETURNING id
              `;
              incomingIds.add(Number(ins.id));
            }
          }
          for (const oldSub of existing.sub_allocations) {
            if (!incomingIds.has(oldSub.id)) {
              await db.sql`DELETE FROM sub_allocations WHERE id = ${oldSub.id} AND project_id = ${id}`;
            }
          }
        }

        const changes: string[] = [];
        if (newAllocated !== existing.allocated_budget) {
          changes.push(
            `ปรับวงเงินจัดสรรจาก ${existing.allocated_budget.toLocaleString('th-TH')} เป็น ${newAllocated.toLocaleString('th-TH')} บาท`
          );
        }
        if (typeof b.name === 'string' && b.name.trim() !== existing.name) {
          changes.push(`เปลี่ยนชื่อโครงการเป็น "${b.name.trim()}"`);
        }
        if (newCloseDate !== existing.close_date) {
          changes.push(`เปลี่ยนวันปิดโครงการเป็น ${formatThaiShort(newCloseDate)}`);
        }
        if (newAllocStatus !== existing.allocation_status) {
          changes.push(`เปลี่ยนสถานะจัดสรรเป็น ${newAllocStatus === 'allocated' ? 'ได้รับจัดสรรแล้ว (OK)' : 'รอจัดสรรจริง'}`);
        }
        if (typeof b.revision_reason === 'string' && b.revision_reason.trim()) {
          changes.push(`เหตุผล: ${b.revision_reason.trim()}`);
        }

        if (changes.length > 0) {
          await db.sql`
            INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail)
            VALUES (${id}, 'ปรับแก้โครงสร้าง/วงเงิน', ${existing.allocated_budget}, ${newAllocated}, ${changes.join(' | ')})
          `;
        }

        return Response.json({ project: await getProjectDetailById(id) });
      }
      if (method === 'DELETE') {
        await db.sql`DELETE FROM projects WHERE id = ${id}`;
        return Response.json({ ok: true });
      }
    }

    // ==================== TRANSACTIONS ====================
    const txIdMatch = pathname.match(/^\/api\/transactions\/(\d+)$/);
    if (txIdMatch) {
      const txId = parseInt(txIdMatch[1], 10);
      if (method === 'PUT') {
        const [existing] = await db.sql<Record<string, unknown>>`SELECT * FROM transactions WHERE id = ${txId}`;
        if (!existing) return jsonErr('ไม่พบรายการตัดงบ', 404);

        const projectId = Number(existing.project_id);
        const b = (await req.json()) as Record<string, unknown>;
        const status = ['disbursed', 'committed', 'planned'].includes(String(b.status))
          ? String(b.status)
          : String(existing.status);
        const isUnknown =
          status === 'disbursed'
            ? false
            : b.is_unknown_amount !== undefined
              ? Boolean(b.is_unknown_amount)
              : Boolean(existing.is_unknown_amount);
        const committed = isUnknown
          ? 0
          : b.committed_amount !== undefined
            ? round2(b.committed_amount)
            : round2(existing.committed_amount);
        const disbursed = isUnknown
          ? 0
          : b.disbursed_amount !== undefined
            ? round2(b.disbursed_amount)
            : round2(existing.disbursed_amount);
        const txDate = b.tx_date !== undefined ? String(b.tx_date).trim() : String(existing.tx_date || '');
        const commitmentDate =
          b.commitment_date !== undefined
            ? String(b.commitment_date).trim()
            : String(existing.commitment_date || '') ||
              (status === 'committed' ? txDate || (await getEffectiveToday()) : '');

        let monthLabel = b.month_label !== undefined ? String(b.month_label).trim() : String(existing.month_label || '');
        if (!monthLabel && /^\d{4}-\d{2}-\d{2}$/.test(txDate || commitmentDate)) {
          const [y, m] = (txDate || commitmentDate).split('-').map(Number);
          const shortMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
          monthLabel = `${shortMonths[m]} ${String(y + 543).slice(-2)}`;
        }

        const subId =
          b.sub_allocation_id === null || b.sub_allocation_id === ''
            ? null
            : b.sub_allocation_id !== undefined
              ? parseInt(String(b.sub_allocation_id), 10)
              : existing.sub_allocation_id != null
                ? Number(existing.sub_allocation_id)
                : null;

        await db.sql`
          UPDATE transactions SET
            sub_allocation_id = ${subId},
            approval_doc = ${b.approval_doc !== undefined ? String(b.approval_doc).trim() : String(existing.approval_doc || '')},
            description = ${b.description !== undefined ? String(b.description).trim() : String(existing.description)},
            committed_amount = ${committed},
            is_unknown_amount = ${isUnknown},
            commitment_date = ${commitmentDate},
            disbursement_doc = ${b.disbursement_doc !== undefined ? String(b.disbursement_doc).trim() : String(existing.disbursement_doc || '')},
            tx_date = ${txDate},
            month_label = ${monthLabel},
            disbursed_amount = ${disbursed},
            status = ${status},
            notes = ${b.notes !== undefined ? String(b.notes).trim() : String(existing.notes || '')},
            updated_at = NOW()
          WHERE id = ${txId}
        `;
        await db.sql`UPDATE projects SET updated_at = NOW() WHERE id = ${projectId}`;

        return Response.json({ project: await getProjectDetailById(projectId) });
      }
      if (method === 'DELETE') {
        const [existing] = await db.sql<{ project_id: number }>`SELECT project_id FROM transactions WHERE id = ${txId}`;
        if (!existing) return jsonErr('ไม่พบรายการตัดงบ', 404);
        await db.sql`DELETE FROM transactions WHERE id = ${txId}`;
        return Response.json({ project: await getProjectDetailById(Number(existing.project_id)) });
      }
    }

    // ==================== EXCEL EXPORT & IMPORT ====================
    const excelYearMatch = pathname.match(/^\/api\/excel\/export\/year\/(\d+)$/);
    if (excelYearMatch && method === 'GET') {
      const yearBe = parseInt(excelYearMatch[1], 10);
      const list = await fetchAllEnrichedProjects({ yearBe });
      const details: ProjectDetail[] = [];
      for (const p of list) {
        const d = await getProjectDetailById(p.id);
        if (d) details.push(d);
      }
      const buf = exportFiscalYearWorkbook(yearBe, details);
      const filename = encodeURIComponent(`บัญชีคุมยอดงบประมาณ_ปี_${yearBe}.xlsx`);
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="budget_${yearBe}.xlsx"; filename*=UTF-8''${filename}`,
        },
      });
    }

    const excelProjMatch = pathname.match(/^\/api\/excel\/export\/project\/(\d+)$/);
    if (excelProjMatch && method === 'GET') {
      const detail = await getProjectDetailById(parseInt(excelProjMatch[1], 10));
      if (!detail) return jsonErr('ไม่พบข้อมูลโครงการ', 404);
      const buf = exportSingleProjectWorkbook(detail);
      const filename = encodeURIComponent(`บัญชีคุมยอด_${detail.code || detail.id}_ปี_${detail.fiscal_year_be}.xlsx`);
      return new Response(new Uint8Array(buf), {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="project_${detail.id}.xlsx"; filename*=UTF-8''${filename}`,
        },
      });
    }

    if (pathname === '/api/excel/preview' && method === 'POST') {
      const form = await req.formData();
      const file = form.get('file');
      if (!file || !(file instanceof File)) {
        return jsonErr('กรุณาเลือกไฟล์ Excel (.xlsx, .xls, .csv)', 400);
      }
      const fallbackYear = parseInt(String(form.get('fallback_year_be') || '2570'), 10) || 2570;
      const buf = Buffer.from(await file.arrayBuffer());
      const projects = parseExcelBuffer(buf, fallbackYear);
      return Response.json({ projects, file_name: file.name });
    }

    if (pathname === '/api/excel/confirm-import' && method === 'POST') {
      const { projects = [], override_year_be } = (await req.json()) as {
        projects: ExcelImportPreviewProject[];
        override_year_be?: number;
      };
      if (!Array.isArray(projects) || projects.length === 0) {
        return jsonErr('ไม่มีรายการโครงการสำหรับนำเข้า', 400);
      }

      let importedProjects = 0;
      let importedTx = 0;

      for (const p of projects) {
        const yearBe = override_year_be || p.fiscal_year_be || 2570;
        const { startDate, endDate } = fiscalYearDates(yearBe);

        await db.sql`
          INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes)
          VALUES (${yearBe}, ${startDate}, ${endDate}, 'active', 'สร้างอัตโนมัติจากการนำเข้า Excel')
          ON CONFLICT (year_be) DO NOTHING
        `;

        const [maxSortRow] = await db.sql<{ m: number }>`
          SELECT COALESCE(MAX(sort_order), 0)::int AS m FROM projects WHERE fiscal_year_be = ${yearBe}
        `;
        const sortOrder = (maxSortRow?.m ?? 0) + 1;

        const [inserted] = await db.sql<{ id: number }>`
          INSERT INTO projects (
            fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
            planned_budget, allocated_budget, allocation_status, allocation_note,
            installment1_amount, installment2_amount, installment3_amount,
            close_date, is_recurring, notes, sort_order
          ) VALUES (
            ${yearBe}, '', ${p.name.trim()}, ${p.plan_group || ''},
            ${p.agency || 'สำนักงานคณะกรรมการอาหารและยา'},
            ${p.fund_source || 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559'},
            ${p.deduction_mode || 'ตัดเอง'},
            ${round2(p.planned_budget || p.allocated_budget)},
            ${round2(p.allocated_budget)},
            ${p.allocation_status === 'pending' ? 'pending' : 'allocated'},
            ${p.allocation_note || ''},
            ${round2(p.installment1_amount || p.allocated_budget)},
            ${round2(p.installment2_amount || 0)},
            ${round2(p.installment3_amount || 0)},
            ${endDate}, TRUE, ${p.notes || ''}, ${sortOrder}
          )
          RETURNING id
        `;

        const projectId = Number(inserted.id);
        importedProjects++;

        await db.sql`
          INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail)
          VALUES (${projectId}, 'นำเข้าจากไฟล์ Excel', 0, ${round2(p.allocated_budget)}, ${`นำเข้าจากชีต "${p.sheet_name}"`})
        `;

        const subMap = new Map<string, number>();
        let seq = 1;
        for (const tx of p.transactions || []) {
          let subId: number | null = null;
          if (tx.sub_allocation_name) {
            if (!subMap.has(tx.sub_allocation_name)) {
              const [sr] = await db.sql<{ id: number }>`
                INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order)
                VALUES (${projectId}, ${tx.sub_allocation_name}, ${round2(tx.sub_allocation_budget || 0)}, '', ${subMap.size + 1})
                RETURNING id
              `;
              subMap.set(tx.sub_allocation_name, Number(sr.id));
            }
            subId = subMap.get(tx.sub_allocation_name) ?? null;
          }

          await db.sql`
            INSERT INTO transactions (
              project_id, sub_allocation_id, seq_no, approval_doc, description,
              committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status
            ) VALUES (
              ${projectId}, ${subId}, ${seq++},
              ${tx.approval_doc || ''}, ${tx.description},
              ${round2(tx.committed_amount)}, ${tx.disbursement_doc || ''},
              ${tx.tx_date || ''}, ${tx.month_label || ''},
              ${round2(tx.disbursed_amount)}, ${tx.status || 'disbursed'}
            )
          `;
          importedTx++;
        }
      }

      return Response.json(
        { ok: true, imported_projects: importedProjects, imported_transactions: importedTx },
        { status: 201 }
      );
    }

    // ==================== BACKUP EXPORT & RESTORE ====================
    if (pathname === '/api/backup/export' && method === 'GET') {
      const payload = {
        exported_at: new Date().toISOString(),
        version: '1.0',
        settings: await db.sql`SELECT * FROM settings WHERE key != 'auth_session_secret'`,
        fiscal_years: await db.sql`SELECT * FROM fiscal_years ORDER BY year_be ASC`,
        projects: await db.sql`SELECT * FROM projects ORDER BY id ASC`,
        sub_allocations: await db.sql`SELECT * FROM sub_allocations ORDER BY id ASC`,
        transactions: await db.sql`SELECT * FROM transactions ORDER BY id ASC`,
        revision_logs: await db.sql`SELECT * FROM revision_logs ORDER BY id ASC`,
      };
      return new Response(JSON.stringify(payload, null, 2), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': 'attachment; filename="budget-backup.json"',
        },
      });
    }

    if (pathname === '/api/backup/restore' && method === 'POST') {
      const b = (await req.json()) as Record<string, unknown>;
      if (!b || !Array.isArray(b.fiscal_years) || !Array.isArray(b.projects)) {
        return jsonErr('ไฟล์สำรองข้อมูลไม่ถูกต้อง', 400);
      }

      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('DELETE FROM revision_logs');
        await client.query('DELETE FROM transactions');
        await client.query('DELETE FROM sub_allocations');
        await client.query('DELETE FROM projects');
        await client.query('DELETE FROM fiscal_years');

        if (Array.isArray(b.settings)) {
          for (const s of b.settings as { key?: string; value?: string }[]) {
            if (s.key && s.key !== 'auth_session_secret') {
              await client.query(
                'INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
                [String(s.key), String(s.value ?? '')]
              );
            }
          }
        }

        for (const fy of b.fiscal_years as Record<string, unknown>[]) {
          await client.query(
            'INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at) VALUES ($1, $2, $3, $4, $5, $6)',
            [fy.year_be, fy.start_date, fy.end_date, fy.status || 'active', fy.notes || '', fy.created_at || new Date().toISOString()]
          );
        }

        for (const p of b.projects as Record<string, unknown>[]) {
          await client.query(
            `INSERT INTO projects (
              id, fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
              planned_budget, allocated_budget, allocation_status, allocation_note,
              installment1_amount, installment1_doc, installment2_amount, installment2_doc,
              installment3_amount, installment3_doc, close_date, alert_days_before,
              project_status, closed_at, is_recurring, parent_project_id, carryover_type,
              notes, sort_order, created_at, updated_at
            ) VALUES (
              $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29
            )`,
            [
              p.id, p.fiscal_year_be, p.code || '', p.name, p.plan_group || '', p.agency || '',
              p.fund_source || '', p.deduction_mode || 'ตัดเอง', p.planned_budget || 0, p.allocated_budget || 0,
              p.allocation_status || 'allocated', p.allocation_note || '', p.installment1_amount || 0, p.installment1_doc || '',
              p.installment2_amount || 0, p.installment2_doc || '', p.installment3_amount || 0, p.installment3_doc || '',
              p.close_date, p.alert_days_before ?? null, p.project_status || 'active', p.closed_at ?? null,
              Boolean(p.is_recurring ?? true), p.parent_project_id ?? null, p.carryover_type || 'new',
              p.notes || '', p.sort_order || 0, p.created_at || new Date().toISOString(), p.updated_at || new Date().toISOString(),
            ]
          );
        }

        if (Array.isArray(b.sub_allocations)) {
          for (const s of b.sub_allocations as Record<string, unknown>[]) {
            await client.query(
              'INSERT INTO sub_allocations (id, project_id, name, allocated_amount, notes, sort_order) VALUES ($1,$2,$3,$4,$5,$6)',
              [s.id, s.project_id, s.name, s.allocated_amount || 0, s.notes || '', s.sort_order || 0]
            );
          }
        }

        if (Array.isArray(b.transactions)) {
          for (const t of b.transactions as Record<string, unknown>[]) {
            await client.query(
              `INSERT INTO transactions (
                id, project_id, sub_allocation_id, seq_no, approval_doc, description,
                committed_amount, is_unknown_amount, commitment_date, disbursement_doc, tx_date, month_label, disbursed_amount,
                status, notes, created_at, updated_at
              ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
              [
                t.id, t.project_id, t.sub_allocation_id ?? null, t.seq_no || 1, t.approval_doc || '',
                t.description, t.committed_amount || 0, Boolean(t.is_unknown_amount), t.commitment_date || '',
                t.disbursement_doc || '', t.tx_date || '',
                t.month_label || '', t.disbursed_amount || 0, t.status || 'disbursed', t.notes || '',
                t.created_at || new Date().toISOString(), t.updated_at || new Date().toISOString(),
              ]
            );
          }
        }

        if (Array.isArray(b.revision_logs)) {
          for (const r of b.revision_logs as Record<string, unknown>[]) {
            await client.query(
              'INSERT INTO revision_logs (id, project_id, action, previous_budget, new_budget, detail, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)',
              [r.id, r.project_id, r.action, r.previous_budget || 0, r.new_budget || 0, r.detail || '', r.created_at || new Date().toISOString()]
            );
          }
        }

        // Resync Postgres SERIAL sequences after explicit ID restore
        for (const tbl of ['projects', 'sub_allocations', 'transactions', 'revision_logs']) {
          await client.query(
            `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE((SELECT MAX(id) FROM ${tbl}), 1), true)`,
            [tbl]
          );
        }

        await client.query('COMMIT');
        return Response.json({ ok: true, restored_projects: (b.projects as unknown[]).length });
      } catch (err) {
        await client.query('ROLLBACK');
        return jsonErr(`กู้คืนข้อมูลไม่สำเร็จ: ${(err as Error).message}`, 400);
      } finally {
        client.release();
      }
    }

    return jsonErr('ไม่พบเส้นทาง API ที่ร้องขอ', 404);
  } catch (err) {
    console.error('[api.mts error]', err);
    return jsonErr(`เกิดข้อผิดพลาดในเซิร์ฟเวอร์: ${(err as Error).message}`, 500);
  }
};

export const config: Config = {
  path: '/api/*',
};
