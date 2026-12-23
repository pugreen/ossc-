import express from 'express';
import multer from 'multer';
import { db, fiscalYearDates, getEffectiveToday, getSessionSecret, getSettings, round2 } from './db.ts';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createDeleteFiscalYearTicket,
  createSessionToken,
  DELETE_COOLDOWN_SECONDS,
  hashPassword,
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  type SessionPayload,
  verifyDeleteFiscalYearTicket,
  verifyPassword,
  verifySessionToken,
} from './auth.ts';
import {
  exportFiscalYearWorkbook,
  exportSingleProjectWorkbook,
  parseExcelBuffer,
} from './excel.ts';
import type {
  AlertLevel,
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
} from '../src/types.ts';

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

// ======================== DATE & ALERT HELPERS ========================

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

// ======================== ENRICHMENT HELPERS ========================

function enrichProjects(whereSql = '', params: (string | number)[] = []): Project[] {
  const settings = getSettings();
  const effectiveToday = getEffectiveToday();

  const rows = db
    .prepare(
      `
      SELECT
        p.*,
        COALESCE((SELECT SUM(t.committed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_committed,
        COALESCE((SELECT SUM(t.disbursed_amount) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_disbursed,
        COALESCE((SELECT SUM(CASE WHEN t.status = 'committed' THEN MAX(t.committed_amount - t.disbursed_amount, 0) ELSE 0 END) FROM transactions t WHERE t.project_id = p.id), 0) AS agg_unpaid_committed,
        (SELECT COUNT(*) FROM transactions t WHERE t.project_id = p.id) AS tx_count,
        (SELECT COUNT(*) FROM sub_allocations s WHERE s.project_id = p.id) AS sub_count
      FROM projects p
      ${whereSql}
      ORDER BY p.fiscal_year_be DESC, p.sort_order ASC, p.id ASC
    `
    )
    .all(...params) as Record<string, unknown>[];

  return rows.map((r) => {
    const allocated = round2(Number(r.allocated_budget));
    const committed = round2(Number(r.agg_committed));
    const disbursed = round2(Number(r.agg_disbursed));
    const unpaidCommitted = round2(Number(r.agg_unpaid_committed));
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
      planned_budget: round2(Number(r.planned_budget)),
      allocated_budget: allocated,
      allocation_status: (r.allocation_status === 'pending' ? 'pending' : 'allocated') as 'allocated' | 'pending',
      allocation_note: String(r.allocation_note || ''),
      installment1_amount: round2(Number(r.installment1_amount)),
      installment1_doc: String(r.installment1_doc || ''),
      installment2_amount: round2(Number(r.installment2_amount)),
      installment2_doc: String(r.installment2_doc || ''),
      installment3_amount: round2(Number(r.installment3_amount)),
      installment3_doc: String(r.installment3_doc || ''),
      close_date: String(r.close_date),
      alert_days_before: r.alert_days_before != null ? Number(r.alert_days_before) : null,
      project_status: (r.project_status === 'closed' ? 'closed' : 'active') as 'active' | 'closed',
      closed_at: r.closed_at ? String(r.closed_at) : null,
      is_recurring: Number(r.is_recurring) === 1,
      parent_project_id: r.parent_project_id != null ? Number(r.parent_project_id) : null,
      carryover_type: (String(r.carryover_type || 'new') as 'new' | 'same' | 'modified'),
      notes: String(r.notes || ''),
      sort_order: Number(r.sort_order || 0),
      created_at: String(r.created_at),
      updated_at: String(r.updated_at),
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
  });
}

function getProjectDetailById(id: number): ProjectDetail | null {
  const list = enrichProjects('WHERE p.id = ?', [id]);
  if (list.length === 0) return null;
  const project = list[0];

  const subRows = db
    .prepare('SELECT * FROM sub_allocations WHERE project_id = ? ORDER BY sort_order ASC, id ASC')
    .all(id) as Record<string, unknown>[];

  const txRows = db
    .prepare(
      `
      SELECT t.*, s.name AS sub_allocation_name
      FROM transactions t
      LEFT JOIN sub_allocations s ON s.id = t.sub_allocation_id
      WHERE t.project_id = ?
      ORDER BY t.seq_no ASC, t.id ASC
    `
    )
    .all(id) as Record<string, unknown>[];

  const subBudgetMap = new Map<number, number>();
  const subSpentMap = new Map<number, number>();
  const subCommittedMap = new Map<number, number>();

  for (const sr of subRows) {
    const sid = Number(sr.id);
    subBudgetMap.set(sid, round2(Number(sr.allocated_amount)));
    subSpentMap.set(sid, 0);
    subCommittedMap.set(sid, 0);
  }

  let runningDisbursed = 0;
  const monthlyMap = new Map<string, { month_key: string; month_label: string; amount: number; count: number }>();

  const transactions: Transaction[] = txRows.map((t, index) => {
    const disbursed = round2(Number(t.disbursed_amount));
    const committed = round2(Number(t.committed_amount));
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
      is_unknown_amount: Number(t.is_unknown_amount || 0) === 1,
      commitment_date: String(t.commitment_date || ''),
      disbursement_doc: String(t.disbursement_doc || ''),
      tx_date: String(t.tx_date || ''),
      month_label: String(t.month_label || ''),
      disbursed_amount: disbursed,
      status: (String(t.status || 'disbursed') as Transaction['status']),
      notes: String(t.notes || ''),
      created_at: String(t.created_at),
      updated_at: String(t.updated_at),
      running_disbursed: runningDisbursed,
      running_remaining: runningRemaining,
      sub_running_remaining: subRunningRemaining,
    };
  });

  const sub_allocations: SubAllocation[] = subRows.map((sr) => {
    const sid = Number(sr.id);
    const alloc = round2(Number(sr.allocated_amount));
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

  const revision_logs = db
    .prepare('SELECT * FROM revision_logs WHERE project_id = ? ORDER BY id DESC')
    .all(id) as unknown as RevisionLog[];

  const monthly_summary = Array.from(monthlyMap.values()).sort((a, b) => a.month_key.localeCompare(b.month_key));

  return {
    ...project,
    sub_allocations,
    transactions,
    revision_logs,
    monthly_summary,
  };
}

function getDisbursementAlerts(): DisbursementAlertsSummary {
  const effectiveToday = getEffectiveToday();
  const windowDays = 30;
  const rows = db
    .prepare(
      `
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
    `
    )
    .all() as Record<string, unknown>[];

  const items: DisbursementAlertItem[] = rows.map((r) => {
    const rawDate =
      String(r.commitment_date || '').trim() ||
      String(r.tx_date || '').trim() ||
      String(r.created_at || '').slice(0, 10) ||
      effectiveToday;
    const commitmentDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : effectiveToday;
    const dueDate = addDays(commitmentDate, windowDays);
    const daysElapsed = diffDays(commitmentDate, effectiveToday);
    const daysRemaining = diffDays(effectiveToday, dueDate);
    const isUnknown = Number(r.is_unknown_amount || 0) === 1;
    const committedAmt = isUnknown ? 0 : round2(Number(r.committed_amount));
    const disbursedAmt = round2(Number(r.disbursed_amount));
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

function getFiscalYearSummaries(): FiscalYearSummary[] {
  const fys = db
    .prepare('SELECT * FROM fiscal_years ORDER BY year_be DESC')
    .all() as Record<string, unknown>[];
  const allProjects = enrichProjects();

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
      status: (fy.status === 'closed' ? 'closed' : 'active') as 'active' | 'closed',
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

// ======================== AUTH ROUTES & MIDDLEWARE ========================

function getRequestSession(req: express.Request): SessionPayload | null {
  const token = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  return verifySessionToken(token, getSessionSecret());
}

function isHttpsRequest(req: express.Request): boolean {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

router.get('/auth/me', (req, res) => {
  const sess = getRequestSession(req);
  if (!sess) {
    return res.json({ authenticated: false, user: null });
  }
  const row = db
    .prepare('SELECT id, username, display_name, role, created_at FROM staff_users WHERE id = ?')
    .get(sess.uid) as Record<string, unknown> | undefined;
  if (!row) {
    return res.json({ authenticated: false, user: null });
  }
  return res.json({
    authenticated: true,
    user: {
      id: Number(row.id),
      username: String(row.username),
      display_name: String(row.display_name),
      role: row.role === 'admin' ? 'admin' : 'staff',
      created_at: String(row.created_at),
    },
  });
});

router.post('/auth/login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!username || !password) {
    return res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน' });
  }
  const user = db
    .prepare('SELECT id, username, display_name, role, password_hash, created_at FROM staff_users WHERE lower(username) = ?')
    .get(username) as Record<string, unknown> | undefined;

  if (!user || !verifyPassword(password, String(user.password_hash || ''))) {
    return res.status(401).json({ error: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' });
  }

  const staffUser = {
    id: Number(user.id),
    username: String(user.username),
    display_name: String(user.display_name),
    role: (user.role === 'admin' ? 'admin' : 'staff') as 'admin' | 'staff',
    created_at: String(user.created_at),
  };

  const token = createSessionToken(
    { uid: staffUser.id, username: staffUser.username, display_name: staffUser.display_name, role: staffUser.role },
    getSessionSecret()
  );
  res.setHeader('Set-Cookie', buildSessionCookie(token, isHttpsRequest(req)));
  return res.json({ authenticated: true, user: staffUser });
});

router.post('/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', buildClearSessionCookie(isHttpsRequest(req)));
  return res.json({ ok: true });
});

// Require valid staff session for all other /api/* routes
router.use((req, res, next) => {
  const sess = getRequestSession(req);
  if (!sess) {
    return res.status(401).json({ error: 'กรุณาเข้าสู่ระบบเจ้าหน้าที่ก่อนใช้งาน' });
  }
  res.locals.session = sess;
  next();
});

router.post('/auth/change-password', (req, res) => {
  const sess = res.locals.session as SessionPayload;
  const currentPassword = String(req.body?.current_password || '');
  const newPassword = String(req.body?.new_password || '');
  if (!currentPassword || newPassword.length < 6) {
    return res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
  }
  const user = db
    .prepare('SELECT id, password_hash FROM staff_users WHERE id = ?')
    .get(sess.uid) as { id: number; password_hash: string } | undefined;
  if (!user || !verifyPassword(currentPassword, user.password_hash)) {
    return res.status(400).json({ error: 'รหัสผ่านเดิมไม่ถูกต้อง' });
  }
  db.prepare('UPDATE staff_users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    new Date().toISOString(),
    user.id
  );
  return res.json({ ok: true });
});

router.get('/auth/users', (_req, res) => {
  const users = db
    .prepare('SELECT id, username, display_name, role, created_at FROM staff_users ORDER BY id ASC')
    .all();
  return res.json({ users });
});

router.post('/auth/users', (req, res) => {
  const sess = res.locals.session as SessionPayload;
  if (sess.role !== 'admin') {
    return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่เพิ่มบัญชีเจ้าหน้าที่ได้' });
  }
  const username = String(req.body?.username || '').trim().toLowerCase();
  const displayName = String(req.body?.display_name || '').trim() || username;
  const password = String(req.body?.password || '');
  const role = req.body?.role === 'admin' ? 'admin' : 'staff';

  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return res.status(400).json({ error: 'ชื่อผู้ใช้ต้องเป็นตัวอักษรอังกฤษ/ตัวเลข 3-32 ตัวอักษร' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
  }
  const exists = db.prepare('SELECT id FROM staff_users WHERE lower(username) = ?').get(username);
  if (exists) {
    return res.status(409).json({ error: `มีชื่อผู้ใช้ "${username}" อยู่ในระบบแล้ว` });
  }
  const now = new Date().toISOString();
  db.prepare(
    'INSERT INTO staff_users (username, display_name, role, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(username, displayName, role, hashPassword(password), now, now);

  const users = db
    .prepare('SELECT id, username, display_name, role, created_at FROM staff_users ORDER BY id ASC')
    .all();
  return res.status(201).json({ users });
});

router.delete('/auth/users/:id', (req, res) => {
  const sess = res.locals.session as SessionPayload;
  if (sess.role !== 'admin') {
    return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่ลบบัญชีเจ้าหน้าที่ได้' });
  }
  const targetId = parseInt(req.params.id, 10);
  if (targetId === sess.uid) {
    return res.status(400).json({ error: 'ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้' });
  }
  const target = db.prepare('SELECT username FROM staff_users WHERE id = ?').get(targetId) as
    | { username: string }
    | undefined;
  if (!target) return res.status(404).json({ error: 'ไม่พบบัญชีเจ้าหน้าที่' });
  if (target.username === 'admin') {
    return res.status(400).json({ error: 'ไม่สามารถลบบัญชี admin หลักได้' });
  }
  db.prepare('DELETE FROM staff_users WHERE id = ?').run(targetId);
  const users = db
    .prepare('SELECT id, username, display_name, role, created_at FROM staff_users ORDER BY id ASC')
    .all();
  return res.json({ users });
});

// ======================== ROUTES ========================

// Settings
router.get('/settings', (_req, res) => {
  res.json({ settings: getSettings(), effective_today: getEffectiveToday() });
});

router.put('/settings', (req, res) => {
  const { alert_days_before_close, organization_name, browser_notifications, simulated_date } = req.body ?? {};
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

  if (alert_days_before_close !== undefined) {
    const num = Math.min(180, Math.max(1, parseInt(String(alert_days_before_close), 10) || 30));
    upsert.run('alert_days_before_close', String(num));
  }
  if (organization_name !== undefined) {
    upsert.run('organization_name', String(organization_name).trim());
  }
  if (browser_notifications !== undefined) {
    upsert.run('browser_notifications', browser_notifications ? 'true' : 'false');
  }
  if (simulated_date !== undefined) {
    const val = String(simulated_date || '').trim();
    upsert.run('simulated_date', /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : '');
  }

  res.json({ settings: getSettings(), effective_today: getEffectiveToday() });
});

// Dashboard
router.get('/dashboard', (req, res) => {
  const fys = getFiscalYearSummaries();
  const requestedYear = req.query.year ? parseInt(String(req.query.year), 10) : null;
  const selectedFy =
    (requestedYear ? fys.find((f) => f.year_be === requestedYear) : null) ||
    fys.find((f) => f.year_be === 2569) ||
    fys[0] ||
    null;

  const allProjects = enrichProjects();
  const projects = selectedFy ? allProjects.filter((p) => p.fiscal_year_be === selectedFy.year_be) : [];

  // Build 12-month fiscal year disbursement series (Oct to Sep)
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
    ? (db
        .prepare(
          `
        SELECT t.tx_date, t.month_label, t.disbursed_amount
        FROM transactions t
        JOIN projects p ON p.id = t.project_id
        WHERE p.fiscal_year_be = ? AND t.disbursed_amount > 0
      `
        )
        .all(selectedFy.year_be) as { tx_date: string; month_label: string; disbursed_amount: number }[])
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

  // Agency breakdown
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

  // Global alerts across ALL fiscal years
  const overdue = allProjects.filter((p) => p.alert.level === 'overdue');
  const warning_1m = allProjects.filter((p) => p.alert.level === 'warning' || p.alert.level === 'urgent');
  const upcoming = allProjects.filter((p) => p.alert.level === 'upcoming');
  const atRiskBudget = round2([...overdue, ...warning_1m].reduce((s, p) => s + Math.max(0, p.remaining_budget), 0));

  res.json({
    fiscal_year: selectedFy,
    effective_today: getEffectiveToday(),
    settings: getSettings(),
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
    disbursement_alerts: getDisbursementAlerts(),
  });
});

// 30-day Disbursement Alerts from Commitments/Loans (ก่อหนี้ผูกพัน / ยืมเงิน)
router.get('/disbursement-alerts', (_req, res) => {
  res.json(getDisbursementAlerts());
});

// Alerts Center
router.get('/alerts', (_req, res) => {
  const allProjects = enrichProjects();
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

  res.json({
    effective_today: getEffectiveToday(),
    settings: getSettings(),
    overdue,
    warning_1m,
    upcoming,
    safe,
    closed,
    at_risk_budget: round2([...overdue, ...warning_1m].reduce((s, p) => s + Math.max(0, p.remaining_budget), 0)),
  });
});

// Fiscal Years
router.get('/fiscal-years', (_req, res) => {
  res.json({ fiscal_years: getFiscalYearSummaries() });
});

router.post('/fiscal-years', (req, res) => {
  const yearBe = parseInt(String(req.body?.year_be), 10);
  if (!yearBe || yearBe < 2550 || yearBe > 2650) {
    return res.status(400).json({ error: 'กรุณาระบุปีงบประมาณ พ.ศ. ที่ถูกต้อง (เช่น 2571)' });
  }
  const existing = db.prepare('SELECT year_be FROM fiscal_years WHERE year_be = ?').get(yearBe);
  if (existing) {
    return res.status(409).json({ error: `มีปีงบประมาณ ${yearBe} อยู่ในระบบแล้ว` });
  }
  const { startDate, endDate } = fiscalYearDates(yearBe);
  db.prepare(
    'INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(yearBe, startDate, endDate, 'active', String(req.body?.notes || ''), new Date().toISOString());

  res.status(201).json({ fiscal_years: getFiscalYearSummaries() });
});

router.put('/fiscal-years/:yearBe', (req, res) => {
  const yearBe = parseInt(req.params.yearBe, 10);
  const { status, notes } = req.body ?? {};
  db.prepare('UPDATE fiscal_years SET status = COALESCE(?, status), notes = COALESCE(?, notes) WHERE year_be = ?').run(
    status ?? null,
    notes ?? null,
    yearBe
  );
  res.json({ fiscal_years: getFiscalYearSummaries() });
});

router.post('/fiscal-years/:yearBe/delete-ticket', (req, res) => {
  const sess = res.locals.session as SessionPayload;
  if (sess.role !== 'admin') {
    return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถลบปีงบประมาณได้' });
  }
  const yearBe = parseInt(req.params.yearBe, 10);
  const exists = db.prepare('SELECT year_be FROM fiscal_years WHERE year_be = ?').get(yearBe);
  if (!exists) {
    return res.status(404).json({ error: `ไม่พบปีงบประมาณ ${yearBe}` });
  }
  const { token, payload } = createDeleteFiscalYearTicket(yearBe, sess.uid, getSessionSecret(), DELETE_COOLDOWN_SECONDS);
  return res.json({
    delete_ticket: token,
    year_be: yearBe,
    cooldown_seconds: DELETE_COOLDOWN_SECONDS,
    unlock_at: payload.unlock_at,
  });
});

router.delete('/fiscal-years/:yearBe', (req, res) => {
  const sess = res.locals.session as SessionPayload;
  if (sess.role !== 'admin') {
    return res.status(403).json({ error: 'เฉพาะผู้ดูแลระบบ (admin) เท่านั้นที่สามารถลบปีงบประมาณได้' });
  }
  const yearBe = parseInt(req.params.yearBe, 10);
  const deleteTicket = String(req.body?.delete_ticket || '').trim();
  const confirmPhrase = String(req.body?.confirm_phrase || '').trim();

  if (confirmPhrase !== `ลบปีงบประมาณ ${yearBe}`) {
    return res.status(400).json({ error: `กรุณาพิมพ์ยืนยัน "${`ลบปีงบประมาณ ${yearBe}`}" ให้ถูกต้อง` });
  }

  const verified = verifyDeleteFiscalYearTicket(deleteTicket, getSessionSecret());
  if (!verified || verified.year_be !== yearBe || verified.uid !== sess.uid) {
    return res.status(400).json({ error: 'รหัสยืนยันการลบไม่ถูกต้องหรือหมดอายุ กรุณาเริ่มขั้นตอนยืนยัน 3 รอบใหม่' });
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (nowSec < verified.unlock_at) {
    const remaining = verified.unlock_at - nowSec;
    return res.status(400).json({
      error: `กรุณารอคูลดาวน์ให้ครบ 3 นาทีก่อนลบ (เหลืออีก ${remaining} วินาที)`,
    });
  }

  db.prepare('DELETE FROM fiscal_years WHERE year_be = ?').run(yearBe);
  res.json({ ok: true, fiscal_years: getFiscalYearSummaries() });
});

// Rollover / Copy & Restructure Projects into a Fiscal Year ("งบจะเปลี่ยนโครง หรือ คงเดิมก็ได้")
router.post('/fiscal-years/:yearBe/rollover', (req, res) => {
  const targetYearBe = parseInt(req.params.yearBe, 10);
  const { notes = '', items = [] } = req.body as { notes?: string; items: RolloverItemPayload[] };

  if (!targetYearBe || targetYearBe < 2550 || targetYearBe > 2650) {
    return res.status(400).json({ error: 'ปีงบประมาณปลายทางไม่ถูกต้อง' });
  }

  const now = new Date().toISOString();
  const { startDate, endDate } = fiscalYearDates(targetYearBe);

  // Ensure target fiscal year exists
  db.prepare(
    `INSERT OR IGNORE INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at)
     VALUES (?, ?, ?, 'active', ?, ?)`
  ).run(targetYearBe, startDate, endDate, notes || `สร้างโครงสร้างงบประมาณ ปี ${targetYearBe}`, now);

  const insertProject = db.prepare(`
    INSERT INTO projects (
      fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
      planned_budget, allocated_budget, allocation_status, allocation_note,
      installment1_amount, installment1_doc, installment2_amount, installment2_doc,
      installment3_amount, installment3_doc, close_date, alert_days_before,
      project_status, closed_at, is_recurring, parent_project_id, carryover_type,
      notes, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 0, '', 0, '', ?, NULL, 'active', NULL, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSub = db.prepare(
    'INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order) VALUES (?, ?, ?, ?, ?)'
  );

  const insertRev = db.prepare(
    'INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  );

  let createdCount = 0;
  let sortBase = (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM projects WHERE fiscal_year_be = ?').get(targetYearBe) as { m: number }).m + 1;

  for (const item of items) {
    if (item.mode === 'drop') continue;
    if (!item.name || !item.name.trim()) continue;

    const closeDate = item.close_date && /^\d{4}-\d{2}-\d{2}$/.test(item.close_date) ? item.close_date : endDate;
    const allocated = round2(item.allocated_budget);
    const planned = round2(item.planned_budget || allocated);
    const inst1 = item.allocation_status === 'pending' ? 0 : allocated;

    const codePrefix = item.agency.includes('สบส') || item.agency.includes('สนับสนุน') ? 'DHSS' : 'FDA';
    const shortYr = String(targetYearBe).slice(-2);
    const code = `${codePrefix}-${shortYr}-${String(sortBase).padStart(2, '0')}`;

    const resIns = insertProject.run(
      targetYearBe,
      code,
      item.name.trim(),
      item.plan_group || `แผนงานคบส.จังหวัดนนทบุรี ปี ${targetYearBe}`,
      item.agency || 'สำนักงานคณะกรรมการอาหารและยา',
      item.fund_source || 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
      item.deduction_mode || 'ตัดเอง',
      planned,
      allocated,
      item.allocation_status === 'pending' ? 'pending' : 'allocated',
      item.allocation_note || '',
      inst1,
      closeDate,
      item.is_recurring === false ? 0 : 1,
      item.source_project_id ?? null,
      item.mode === 'same' ? 'same' : item.mode === 'modified' ? 'modified' : 'new',
      item.notes || '',
      sortBase++,
      now,
      now
    );

    const newProjectId = Number(resIns.lastInsertRowid);
    createdCount++;

    const actionLabel =
      item.mode === 'same'
        ? 'ยกยอดคงโครงเดิม'
        : item.mode === 'modified'
          ? 'ยกยอดพร้อมปรับเปลี่ยนโครงสร้าง'
          : 'เพิ่มโครงการใหม่ประจำปี';

    insertRev.run(
      newProjectId,
      actionLabel,
      0,
      allocated,
      `${actionLabel}เข้าสู่ปีงบประมาณ ${targetYearBe} วงเงิน ${allocated.toLocaleString('th-TH')} บาท`,
      now
    );

    // Handle sub-allocations
    if (item.sub_allocations && item.sub_allocations.length > 0) {
      let sIdx = 1;
      for (const s of item.sub_allocations) {
        if (!s.name?.trim()) continue;
        insertSub.run(newProjectId, s.name.trim(), round2(s.allocated_amount), s.notes || '', sIdx++);
      }
    } else if (item.copy_sub_allocations && item.source_project_id) {
      const oldSubs = db
        .prepare('SELECT name, allocated_amount, notes, sort_order FROM sub_allocations WHERE project_id = ? ORDER BY sort_order ASC')
        .all(item.source_project_id) as { name: string; allocated_amount: number; notes: string; sort_order: number }[];
      for (const s of oldSubs) {
        insertSub.run(newProjectId, s.name, round2(s.allocated_amount), s.notes || '', s.sort_order);
      }
    }
  }

  res.status(201).json({
    ok: true,
    target_year_be: targetYearBe,
    created_count: createdCount,
    fiscal_years: getFiscalYearSummaries(),
  });
});

// Projects CRUD
router.get('/projects', (req, res) => {
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (req.query.year) {
    where.push('p.fiscal_year_be = ?');
    params.push(parseInt(String(req.query.year), 10));
  }
  if (req.query.agency) {
    where.push('p.agency = ?');
    params.push(String(req.query.agency));
  }

  let projects = enrichProjects(where.length ? `WHERE ${where.join(' AND ')}` : '', params);

  const search = String(req.query.search || '').trim().toLowerCase();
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

  const alertFilter = String(req.query.alert || '');
  if (alertFilter === 'attention') {
    projects = projects.filter((p) => ['overdue', 'urgent', 'warning'].includes(p.alert.level));
  } else if (alertFilter === 'pending') {
    projects = projects.filter((p) => p.allocation_status === 'pending');
  } else if (alertFilter === 'closed') {
    projects = projects.filter((p) => p.project_status === 'closed');
  }

  res.json({ projects });
});

router.get('/projects/:id', (req, res) => {
  const detail = getProjectDetailById(parseInt(req.params.id, 10));
  if (!detail) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });
  res.json({ project: detail });
});

router.post('/projects', (req, res) => {
  const b = req.body ?? {};
  const yearBe = parseInt(String(b.fiscal_year_be), 10);
  if (!yearBe || !b.name?.trim()) {
    return res.status(400).json({ error: 'กรุณาระบุปีงบประมาณและชื่อโครงการ' });
  }

  const now = new Date().toISOString();
  const { startDate, endDate } = fiscalYearDates(yearBe);

  // Ensure fiscal year exists
  db.prepare(
    `INSERT OR IGNORE INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at)
     VALUES (?, ?, ?, 'active', '', ?)`
  ).run(yearBe, startDate, endDate, now);

  const allocated = round2(b.allocated_budget);
  const planned = round2(b.planned_budget ?? allocated);
  const inst1 = b.installment1_amount !== undefined ? round2(b.installment1_amount) : b.allocation_status === 'pending' ? 0 : allocated;
  const inst2 = round2(b.installment2_amount || 0);
  const inst3 = round2(b.installment3_amount || 0);
  const closeDate = b.close_date && /^\d{4}-\d{2}-\d{2}$/.test(b.close_date) ? b.close_date : endDate;

  const sortOrder =
    (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM projects WHERE fiscal_year_be = ?').get(yearBe) as { m: number }).m + 1;

  const resIns = db
    .prepare(
      `
      INSERT INTO projects (
        fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
        planned_budget, allocated_budget, allocation_status, allocation_note,
        installment1_amount, installment1_doc, installment2_amount, installment2_doc,
        installment3_amount, installment3_doc, close_date, alert_days_before,
        project_status, closed_at, is_recurring, parent_project_id, carryover_type,
        notes, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NULL, ?, NULL, 'new', ?, ?, ?, ?)
    `
    )
    .run(
      yearBe,
      String(b.code || '').trim(),
      String(b.name).trim(),
      String(b.plan_group || '').trim(),
      String(b.agency || 'สำนักงานคณะกรรมการอาหารและยา').trim(),
      String(b.fund_source || 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559').trim(),
      String(b.deduction_mode || 'ตัดเอง').trim(),
      planned,
      allocated,
      b.allocation_status === 'pending' ? 'pending' : 'allocated',
      String(b.allocation_note || '').trim(),
      inst1,
      String(b.installment1_doc || '').trim(),
      inst2,
      String(b.installment2_doc || '').trim(),
      inst3,
      String(b.installment3_doc || '').trim(),
      closeDate,
      b.alert_days_before ? parseInt(String(b.alert_days_before), 10) : null,
      b.is_recurring === false ? 0 : 1,
      String(b.notes || '').trim(),
      sortOrder,
      now,
      now
    );

  const projectId = Number(resIns.lastInsertRowid);

  if (Array.isArray(b.sub_allocations)) {
    const insSub = db.prepare(
      'INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order) VALUES (?, ?, ?, ?, ?)'
    );
    b.sub_allocations.forEach((s: { name: string; allocated_amount: number; notes?: string }, i: number) => {
      if (s.name?.trim()) {
        insSub.run(projectId, s.name.trim(), round2(s.allocated_amount), s.notes || '', i + 1);
      }
    });
  }

  db.prepare(
    'INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    projectId,
    'สร้างโครงการใหม่',
    0,
    allocated,
    `สร้างบัญชีคุมยอดงบประมาณ วงเงิน ${allocated.toLocaleString('th-TH')} บาท (วันปิดโครงการ ${formatThaiShort(closeDate)})`,
    now
  );

  res.status(201).json({ project: getProjectDetailById(projectId) });
});

router.put('/projects/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = getProjectDetailById(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });

  const b = req.body ?? {};
  const now = new Date().toISOString();

  const newAllocated = b.allocated_budget !== undefined ? round2(b.allocated_budget) : existing.allocated_budget;
  const newPlanned = b.planned_budget !== undefined ? round2(b.planned_budget) : existing.planned_budget;
  const newCloseDate =
    b.close_date && /^\d{4}-\d{2}-\d{2}$/.test(b.close_date) ? b.close_date : existing.close_date;

  db.prepare(
    `
    UPDATE projects SET
      code = ?, name = ?, plan_group = ?, agency = ?, fund_source = ?, deduction_mode = ?,
      planned_budget = ?, allocated_budget = ?, allocation_status = ?, allocation_note = ?,
      installment1_amount = ?, installment1_doc = ?,
      installment2_amount = ?, installment2_doc = ?,
      installment3_amount = ?, installment3_doc = ?,
      close_date = ?, alert_days_before = ?, is_recurring = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    b.code !== undefined ? String(b.code).trim() : existing.code,
    b.name !== undefined ? String(b.name).trim() : existing.name,
    b.plan_group !== undefined ? String(b.plan_group).trim() : existing.plan_group,
    b.agency !== undefined ? String(b.agency).trim() : existing.agency,
    b.fund_source !== undefined ? String(b.fund_source).trim() : existing.fund_source,
    b.deduction_mode !== undefined ? String(b.deduction_mode).trim() : existing.deduction_mode,
    newPlanned,
    newAllocated,
    b.allocation_status === 'pending' ? 'pending' : b.allocation_status === 'allocated' ? 'allocated' : existing.allocation_status,
    b.allocation_note !== undefined ? String(b.allocation_note).trim() : existing.allocation_note,
    b.installment1_amount !== undefined ? round2(b.installment1_amount) : existing.installment1_amount,
    b.installment1_doc !== undefined ? String(b.installment1_doc).trim() : existing.installment1_doc,
    b.installment2_amount !== undefined ? round2(b.installment2_amount) : existing.installment2_amount,
    b.installment2_doc !== undefined ? String(b.installment2_doc).trim() : existing.installment2_doc,
    b.installment3_amount !== undefined ? round2(b.installment3_amount) : existing.installment3_amount,
    b.installment3_doc !== undefined ? String(b.installment3_doc).trim() : existing.installment3_doc,
    newCloseDate,
    b.alert_days_before === '' || b.alert_days_before === null
      ? null
      : b.alert_days_before !== undefined
        ? parseInt(String(b.alert_days_before), 10)
        : existing.alert_days_before,
    b.is_recurring !== undefined ? (b.is_recurring ? 1 : 0) : existing.is_recurring ? 1 : 0,
    b.notes !== undefined ? String(b.notes).trim() : existing.notes,
    now,
    id
  );

  // Sync sub-allocations if provided
  if (Array.isArray(b.sub_allocations)) {
    const incomingIds = new Set<number>();
    const updSub = db.prepare('UPDATE sub_allocations SET name = ?, allocated_amount = ?, notes = ?, sort_order = ? WHERE id = ? AND project_id = ?');
    const insSub = db.prepare('INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order) VALUES (?, ?, ?, ?, ?)');

    b.sub_allocations.forEach((s: { id?: number; name: string; allocated_amount: number; notes?: string }, i: number) => {
      if (!s.name?.trim()) return;
      if (s.id) {
        incomingIds.add(Number(s.id));
        updSub.run(s.name.trim(), round2(s.allocated_amount), s.notes || '', i + 1, Number(s.id), id);
      } else {
        const r = insSub.run(id, s.name.trim(), round2(s.allocated_amount), s.notes || '', i + 1);
        incomingIds.add(Number(r.lastInsertRowid));
      }
    });

    for (const oldSub of existing.sub_allocations) {
      if (!incomingIds.has(oldSub.id)) {
        db.prepare('DELETE FROM sub_allocations WHERE id = ? AND project_id = ?').run(oldSub.id, id);
      }
    }
  }

  // Record revision log
  const changes: string[] = [];
  if (newAllocated !== existing.allocated_budget) {
    changes.push(
      `ปรับวงเงินจัดสรรจาก ${existing.allocated_budget.toLocaleString('th-TH')} เป็น ${newAllocated.toLocaleString('th-TH')} บาท`
    );
  }
  if (b.name && b.name.trim() !== existing.name) {
    changes.push(`เปลี่ยนชื่อโครงการเป็น "${b.name.trim()}"`);
  }
  if (newCloseDate !== existing.close_date) {
    changes.push(`เปลี่ยนวันปิดโครงการเป็น ${formatThaiShort(newCloseDate)}`);
  }
  if (b.allocation_status && b.allocation_status !== existing.allocation_status) {
    changes.push(`เปลี่ยนสถานะจัดสรรเป็น ${b.allocation_status === 'allocated' ? 'ได้รับจัดสรรแล้ว (OK)' : 'รอจัดสรรจริง'}`);
  }
  if (b.revision_reason?.trim()) {
    changes.push(`เหตุผล: ${String(b.revision_reason).trim()}`);
  }

  if (changes.length > 0) {
    db.prepare(
      'INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, 'ปรับแก้โครงสร้าง/วงเงิน', existing.allocated_budget, newAllocated, changes.join(' | '), now);
  }

  res.json({ project: getProjectDetailById(id) });
});

router.post('/projects/:id/close', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = getProjectDetailById(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });

  const now = new Date().toISOString();
  const note = String(req.body?.note || '').trim();
  db.prepare('UPDATE projects SET project_status = ?, closed_at = ?, updated_at = ? WHERE id = ?').run('closed', now, now, id);
  db.prepare(
    'INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    'ปิดโครงการ',
    existing.allocated_budget,
    existing.allocated_budget,
    `ปิดโครงการ (เบิกจ่ายสะสม ${existing.total_disbursed.toLocaleString('th-TH')} บาท / คงเหลือ ${existing.remaining_budget.toLocaleString('th-TH')} บาท)${note ? ` — ${note}` : ''}`,
    now
  );

  res.json({ project: getProjectDetailById(id) });
});

router.post('/projects/:id/reopen', (req, res) => {
  const id = parseInt(req.params.id, 10);
  const existing = getProjectDetailById(id);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });

  const now = new Date().toISOString();
  db.prepare('UPDATE projects SET project_status = ?, closed_at = NULL, updated_at = ? WHERE id = ?').run('active', now, id);
  db.prepare(
    'INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, 'เปิดโครงการอีกครั้ง', existing.allocated_budget, existing.allocated_budget, 'เปลี่ยนสถานะกลับเป็นกำลังดำเนินการ', now);

  res.json({ project: getProjectDetailById(id) });
});

router.delete('/projects/:id', (req, res) => {
  const id = parseInt(req.params.id, 10);
  db.prepare('DELETE FROM projects WHERE id = ?').run(id);
  res.json({ ok: true });
});

// Transactions CRUD
router.post('/projects/:id/transactions', (req, res) => {
  const projectId = parseInt(req.params.id, 10);
  const existing = getProjectDetailById(projectId);
  if (!existing) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });

  const b = req.body ?? {};
  if (!b.description?.trim()) {
    return res.status(400).json({ error: 'กรุณาระบุชื่อรายการตัดงบ/เบิกจ่าย' });
  }

  const now = new Date().toISOString();
  const nextSeq =
    (db.prepare('SELECT COALESCE(MAX(seq_no), 0) as m FROM transactions WHERE project_id = ?').get(projectId) as { m: number }).m + 1;

  const status = (['disbursed', 'committed', 'planned'].includes(b.status) ? b.status : 'disbursed') as Transaction['status'];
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
          : getEffectiveToday()
        : '';

  if (!monthLabel && /^\d{4}-\d{2}-\d{2}$/.test(txDate || commitmentDate)) {
    const [y, m] = (txDate || commitmentDate).split('-').map(Number);
    const shortMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    monthLabel = `${shortMonths[m]} ${String(y + 543).slice(-2)}`;
  }

  db.prepare(
    `
    INSERT INTO transactions (
      project_id, sub_allocation_id, seq_no, approval_doc, description,
      committed_amount, is_unknown_amount, commitment_date, disbursement_doc, tx_date, month_label, disbursed_amount,
      status, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    projectId,
    b.sub_allocation_id ? parseInt(String(b.sub_allocation_id), 10) : null,
    nextSeq,
    String(b.approval_doc || '').trim(),
    String(b.description).trim(),
    committed,
    isUnknown ? 1 : 0,
    commitmentDate,
    String(b.disbursement_doc || '').trim(),
    txDate,
    monthLabel,
    disbursed,
    status,
    String(b.notes || '').trim(),
    now,
    now
  );

  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now, projectId);
  res.status(201).json({ project: getProjectDetailById(projectId) });
});

router.put('/transactions/:txId', (req, res) => {
  const txId = parseInt(req.params.txId, 10);
  const existing = db.prepare('SELECT * FROM transactions WHERE id = ?').get(txId) as Record<string, unknown> | undefined;
  if (!existing) return res.status(404).json({ error: 'ไม่พบรายการตัดงบ' });

  const projectId = Number(existing.project_id);
  const b = req.body ?? {};
  const now = new Date().toISOString();

  const status = ['disbursed', 'committed', 'planned'].includes(b.status) ? b.status : String(existing.status);
  const isUnknown =
    status === 'disbursed'
      ? false
      : b.is_unknown_amount !== undefined
        ? Boolean(b.is_unknown_amount)
        : Number(existing.is_unknown_amount || 0) === 1;
  const committed = isUnknown
    ? 0
    : b.committed_amount !== undefined
      ? round2(b.committed_amount)
      : round2(Number(existing.committed_amount));
  const disbursed = isUnknown
    ? 0
    : b.disbursed_amount !== undefined
      ? round2(b.disbursed_amount)
      : round2(Number(existing.disbursed_amount));
  const txDate = b.tx_date !== undefined ? String(b.tx_date).trim() : String(existing.tx_date || '');
  const commitmentDate =
    b.commitment_date !== undefined
      ? String(b.commitment_date).trim()
      : String(existing.commitment_date || '') || (status === 'committed' ? txDate || getEffectiveToday() : '');

  let monthLabel = b.month_label !== undefined ? String(b.month_label).trim() : String(existing.month_label || '');
  if (!monthLabel && /^\d{4}-\d{2}-\d{2}$/.test(txDate || commitmentDate)) {
    const [y, m] = (txDate || commitmentDate).split('-').map(Number);
    const shortMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    monthLabel = `${shortMonths[m]} ${String(y + 543).slice(-2)}`;
  }

  db.prepare(
    `
    UPDATE transactions SET
      sub_allocation_id = ?, approval_doc = ?, description = ?, committed_amount = ?,
      is_unknown_amount = ?, commitment_date = ?,
      disbursement_doc = ?, tx_date = ?, month_label = ?, disbursed_amount = ?,
      status = ?, notes = ?, updated_at = ?
    WHERE id = ?
  `
  ).run(
    b.sub_allocation_id === null || b.sub_allocation_id === ''
      ? null
      : b.sub_allocation_id !== undefined
        ? parseInt(String(b.sub_allocation_id), 10)
        : existing.sub_allocation_id != null
          ? Number(existing.sub_allocation_id)
          : null,
    b.approval_doc !== undefined ? String(b.approval_doc).trim() : String(existing.approval_doc || ''),
    b.description !== undefined ? String(b.description).trim() : String(existing.description),
    committed,
    isUnknown ? 1 : 0,
    commitmentDate,
    b.disbursement_doc !== undefined ? String(b.disbursement_doc).trim() : String(existing.disbursement_doc || ''),
    txDate,
    monthLabel,
    disbursed,
    status,
    b.notes !== undefined ? String(b.notes).trim() : String(existing.notes || ''),
    now,
    txId
  );

  db.prepare('UPDATE projects SET updated_at = ? WHERE id = ?').run(now, projectId);
  res.json({ project: getProjectDetailById(projectId) });
});

router.delete('/transactions/:txId', (req, res) => {
  const txId = parseInt(req.params.txId, 10);
  const existing = db.prepare('SELECT project_id FROM transactions WHERE id = ?').get(txId) as { project_id: number } | undefined;
  if (!existing) return res.status(404).json({ error: 'ไม่พบรายการตัดงบ' });

  db.prepare('DELETE FROM transactions WHERE id = ?').run(txId);
  res.json({ project: getProjectDetailById(existing.project_id) });
});

// Excel Export
router.get('/excel/export/year/:yearBe', (req, res) => {
  const yearBe = parseInt(req.params.yearBe, 10);
  const list = enrichProjects('WHERE p.fiscal_year_be = ?', [yearBe]);
  const details = list.map((p) => getProjectDetailById(p.id)!).filter(Boolean);
  const buf = exportFiscalYearWorkbook(yearBe, details);
  const filename = encodeURIComponent(`บัญชีคุมยอดงบประมาณ_ปี_${yearBe}.xlsx`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="budget_${yearBe}.xlsx"; filename*=UTF-8''${filename}`);
  res.send(buf);
});

router.get('/excel/export/project/:id', (req, res) => {
  const detail = getProjectDetailById(parseInt(req.params.id, 10));
  if (!detail) return res.status(404).json({ error: 'ไม่พบข้อมูลโครงการ' });
  const buf = exportSingleProjectWorkbook(detail);
  const filename = encodeURIComponent(`บัญชีคุมยอด_${detail.code || detail.id}_ปี_${detail.fiscal_year_be}.xlsx`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="project_${detail.id}.xlsx"; filename*=UTF-8''${filename}`);
  res.send(buf);
});

// Excel Import Preview & Commit
router.post('/excel/preview', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'กรุณาเลือกไฟล์ Excel (.xlsx, .xls, .csv)' });
  try {
    const fallbackYear = parseInt(String(req.body?.fallback_year_be || '2570'), 10) || 2570;
    const projects = parseExcelBuffer(req.file.buffer, fallbackYear);
    res.json({ projects, file_name: req.file.originalname });
  } catch (err) {
    res.status(400).json({ error: `ไม่สามารถอ่านไฟล์ Excel ได้: ${(err as Error).message}` });
  }
});

router.post('/excel/confirm-import', (req, res) => {
  const { projects = [], override_year_be } = req.body as {
    projects: ExcelImportPreviewProject[];
    override_year_be?: number;
  };
  if (!Array.isArray(projects) || projects.length === 0) {
    return res.status(400).json({ error: 'ไม่มีรายการโครงการสำหรับนำเข้า' });
  }

  const now = new Date().toISOString();
  let importedProjects = 0;
  let importedTx = 0;

  for (const p of projects) {
    const yearBe = override_year_be || p.fiscal_year_be || 2570;
    const { startDate, endDate } = fiscalYearDates(yearBe);

    db.prepare(
      `INSERT OR IGNORE INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at)
       VALUES (?, ?, ?, 'active', 'สร้างอัตโนมัติจากการนำเข้า Excel', ?)`
    ).run(yearBe, startDate, endDate, now);

    const sortOrder =
      (db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM projects WHERE fiscal_year_be = ?').get(yearBe) as { m: number }).m + 1;

    const r = db
      .prepare(
        `
      INSERT INTO projects (
        fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
        planned_budget, allocated_budget, allocation_status, allocation_note,
        installment1_amount, installment1_doc, installment2_amount, installment2_doc,
        installment3_amount, installment3_doc, close_date, alert_days_before,
        project_status, closed_at, is_recurring, parent_project_id, carryover_type,
        notes, sort_order, created_at, updated_at
      ) VALUES (?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, '', ?, '', ?, NULL, 'active', NULL, 1, NULL, 'new', ?, ?, ?, ?)
    `
      )
      .run(
        yearBe,
        p.name.trim(),
        p.plan_group || '',
        p.agency || 'สำนักงานคณะกรรมการอาหารและยา',
        p.fund_source || 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
        p.deduction_mode || 'ตัดเอง',
        round2(p.planned_budget || p.allocated_budget),
        round2(p.allocated_budget),
        p.allocation_status === 'pending' ? 'pending' : 'allocated',
        p.allocation_note || '',
        round2(p.installment1_amount || p.allocated_budget),
        round2(p.installment2_amount || 0),
        round2(p.installment3_amount || 0),
        endDate,
        p.notes || '',
        sortOrder,
        now,
        now
      );

    const projectId = Number(r.lastInsertRowid);
    importedProjects++;

    db.prepare(
      'INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(projectId, 'นำเข้าจากไฟล์ Excel', 0, round2(p.allocated_budget), `นำเข้าจากชีต "${p.sheet_name}"`, now);

    const subMap = new Map<string, number>();
    let seq = 1;
    for (const tx of p.transactions || []) {
      let subId: number | null = null;
      if (tx.sub_allocation_name) {
        if (!subMap.has(tx.sub_allocation_name)) {
          const sr = db
            .prepare('INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order) VALUES (?, ?, ?, ?, ?)')
            .run(projectId, tx.sub_allocation_name, round2(tx.sub_allocation_budget || 0), '', subMap.size + 1);
          subMap.set(tx.sub_allocation_name, Number(sr.lastInsertRowid));
        }
        subId = subMap.get(tx.sub_allocation_name) ?? null;
      }

      db.prepare(
        `
        INSERT INTO transactions (
          project_id, sub_allocation_id, seq_no, approval_doc, description,
          committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount,
          status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)
      `
      ).run(
        projectId,
        subId,
        seq++,
        tx.approval_doc || '',
        tx.description,
        round2(tx.committed_amount),
        tx.disbursement_doc || '',
        tx.tx_date || '',
        tx.month_label || '',
        round2(tx.disbursed_amount),
        tx.status || 'disbursed',
        now,
        now
      );
      importedTx++;
    }
  }

  res.status(201).json({ ok: true, imported_projects: importedProjects, imported_transactions: importedTx });
});

// JSON Backup Export
router.get('/backup/export', (_req, res) => {
  const payload = {
    exported_at: new Date().toISOString(),
    version: '1.0',
    settings: db.prepare("SELECT * FROM settings WHERE key != 'auth_session_secret'").all(),
    fiscal_years: db.prepare('SELECT * FROM fiscal_years ORDER BY year_be ASC').all(),
    projects: db.prepare('SELECT * FROM projects ORDER BY id ASC').all(),
    sub_allocations: db.prepare('SELECT * FROM sub_allocations ORDER BY id ASC').all(),
    transactions: db.prepare('SELECT * FROM transactions ORDER BY id ASC').all(),
    revision_logs: db.prepare('SELECT * FROM revision_logs ORDER BY id ASC').all(),
  };
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="budget-backup.json"');
  res.send(JSON.stringify(payload, null, 2));
});

router.post('/backup/restore', (req, res) => {
  const b = req.body;
  if (!b || !Array.isArray(b.fiscal_years) || !Array.isArray(b.projects)) {
    return res.status(400).json({ error: 'ไฟล์สำรองข้อมูลไม่ถูกต้อง' });
  }
  try {
    db.exec('BEGIN TRANSACTION;');
    db.exec('DELETE FROM revision_logs; DELETE FROM transactions; DELETE FROM sub_allocations; DELETE FROM projects; DELETE FROM fiscal_years;');

    if (Array.isArray(b.settings)) {
      const upSet = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
      for (const s of b.settings) {
        if (s.key && s.key !== 'auth_session_secret') upSet.run(String(s.key), String(s.value ?? ''));
      }
    }

    const insFy = db.prepare(
      'INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    for (const fy of b.fiscal_years) {
      insFy.run(fy.year_be, fy.start_date, fy.end_date, fy.status || 'active', fy.notes || '', fy.created_at || new Date().toISOString());
    }

    const insProj = db.prepare(`
      INSERT INTO projects (
        id, fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
        planned_budget, allocated_budget, allocation_status, allocation_note,
        installment1_amount, installment1_doc, installment2_amount, installment2_doc,
        installment3_amount, installment3_doc, close_date, alert_days_before,
        project_status, closed_at, is_recurring, parent_project_id, carryover_type,
        notes, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const p of b.projects) {
      insProj.run(
        p.id, p.fiscal_year_be, p.code || '', p.name, p.plan_group || '', p.agency || '',
        p.fund_source || '', p.deduction_mode || 'ตัดเอง', p.planned_budget || 0, p.allocated_budget || 0,
        p.allocation_status || 'allocated', p.allocation_note || '', p.installment1_amount || 0, p.installment1_doc || '',
        p.installment2_amount || 0, p.installment2_doc || '', p.installment3_amount || 0, p.installment3_doc || '',
        p.close_date, p.alert_days_before ?? null, p.project_status || 'active', p.closed_at ?? null,
        p.is_recurring ?? 1, p.parent_project_id ?? null, p.carryover_type || 'new',
        p.notes || '', p.sort_order || 0, p.created_at || new Date().toISOString(), p.updated_at || new Date().toISOString()
      );
    }

    if (Array.isArray(b.sub_allocations)) {
      const insSub = db.prepare('INSERT INTO sub_allocations (id, project_id, name, allocated_amount, notes, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
      for (const s of b.sub_allocations) {
        insSub.run(s.id, s.project_id, s.name, s.allocated_amount || 0, s.notes || '', s.sort_order || 0);
      }
    }

    if (Array.isArray(b.transactions)) {
      const insTx = db.prepare(`
        INSERT INTO transactions (
          id, project_id, sub_allocation_id, seq_no, approval_doc, description,
          committed_amount, is_unknown_amount, commitment_date, disbursement_doc, tx_date, month_label, disbursed_amount,
          status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const t of b.transactions) {
        insTx.run(
          t.id, t.project_id, t.sub_allocation_id ?? null, t.seq_no || 1, t.approval_doc || '',
          t.description, t.committed_amount || 0, t.is_unknown_amount ? 1 : 0, t.commitment_date || '',
          t.disbursement_doc || '', t.tx_date || '',
          t.month_label || '', t.disbursed_amount || 0, t.status || 'disbursed', t.notes || '',
          t.created_at || new Date().toISOString(), t.updated_at || new Date().toISOString()
        );
      }
    }

    if (Array.isArray(b.revision_logs)) {
      const insRev = db.prepare('INSERT INTO revision_logs (id, project_id, action, previous_budget, new_budget, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
      for (const r of b.revision_logs) {
        insRev.run(r.id, r.project_id, r.action, r.previous_budget || 0, r.new_budget || 0, r.detail || '', r.created_at || new Date().toISOString());
      }
    }

    db.exec('COMMIT;');
    res.json({ ok: true, restored_projects: b.projects.length });
  } catch (err) {
    db.exec('ROLLBACK;');
    res.status(400).json({ error: `กู้คืนข้อมูลไม่สำเร็จ: ${(err as Error).message}` });
  }
});

export default router;
