import type {
  AppSettings,
  DashboardData,
  DisbursementAlertsSummary,
  ExcelImportPreviewProject,
  FiscalYearSummary,
  Project,
  ProjectDetail,
  RolloverItemPayload,
  StaffUser,
} from './types';

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  unauthorizedHandler = fn;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: options?.body instanceof FormData ? undefined : { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let msg = `เกิดข้อผิดพลาด (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore json parse error
    }
    if (res.status === 401 && !url.startsWith('/api/auth/')) {
      unauthorizedHandler?.();
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getMe: () => request<{ authenticated: boolean; user: StaffUser | null }>('/api/auth/me'),

  login: (username: string, password: string) =>
    request<{ authenticated: boolean; user: StaffUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  changePassword: (current_password: string, new_password: string) =>
    request<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password }),
    }),

  getStaffUsers: () => request<{ users: StaffUser[] }>('/api/auth/users'),

  createStaffUser: (payload: { username: string; display_name: string; password: string; role: 'admin' | 'staff' }) =>
    request<{ users: StaffUser[] }>('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteStaffUser: (id: number) =>
    request<{ users: StaffUser[] }>(`/api/auth/users/${id}`, {
      method: 'DELETE',
    }),
  getSettings: () => request<{ settings: AppSettings; effective_today: string }>('/api/settings'),

  updateSettings: (payload: Partial<AppSettings>) =>
    request<{ settings: AppSettings; effective_today: string }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  getDashboard: (year?: number) =>
    request<DashboardData>(year ? `/api/dashboard?year=${year}` : '/api/dashboard'),

  getDisbursementAlerts: () => request<DisbursementAlertsSummary>('/api/disbursement-alerts'),

  getAlerts: () =>
    request<{
      effective_today: string;
      settings: AppSettings;
      overdue: Project[];
      warning_1m: Project[];
      upcoming: Project[];
      safe: Project[];
      closed: Project[];
      at_risk_budget: number;
    }>('/api/alerts'),

  getFiscalYears: () => request<{ fiscal_years: FiscalYearSummary[] }>('/api/fiscal-years'),

  createFiscalYear: (year_be: number, notes = '') =>
    request<{ fiscal_years: FiscalYearSummary[] }>('/api/fiscal-years', {
      method: 'POST',
      body: JSON.stringify({ year_be, notes }),
    }),

  rolloverFiscalYear: (targetYearBe: number, items: RolloverItemPayload[], notes = '') =>
    request<{ ok: boolean; target_year_be: number; created_count: number; fiscal_years: FiscalYearSummary[] }>(
      `/api/fiscal-years/${targetYearBe}/rollover`,
      {
        method: 'POST',
        body: JSON.stringify({ items, notes }),
      }
    ),

  requestDeleteFiscalYearTicket: (yearBe: number) =>
    request<{ delete_ticket: string; year_be: number; cooldown_seconds: number; unlock_at: number }>(
      `/api/fiscal-years/${yearBe}/delete-ticket`,
      { method: 'POST' }
    ),

  deleteFiscalYear: (yearBe: number, delete_ticket: string, confirm_phrase: string) =>
    request<{ ok: boolean; fiscal_years: FiscalYearSummary[] }>(`/api/fiscal-years/${yearBe}`, {
      method: 'DELETE',
      body: JSON.stringify({ delete_ticket, confirm_phrase }),
    }),

  getProjects: (params?: { year?: number; search?: string; agency?: string; alert?: string }) => {
    const q = new URLSearchParams();
    if (params?.year) q.set('year', String(params.year));
    if (params?.search) q.set('search', params.search);
    if (params?.agency) q.set('agency', params.agency);
    if (params?.alert) q.set('alert', params.alert);
    const qs = q.toString();
    return request<{ projects: Project[] }>(`/api/projects${qs ? `?${qs}` : ''}`);
  },

  getProjectDetail: (id: number) => request<{ project: ProjectDetail }>(`/api/projects/${id}`),

  createProject: (payload: Record<string, unknown>) =>
    request<{ project: ProjectDetail }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProject: (id: number, payload: Record<string, unknown>) =>
    request<{ project: ProjectDetail }>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  closeProject: (id: number, note = '') =>
    request<{ project: ProjectDetail }>(`/api/projects/${id}/close`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),

  reopenProject: (id: number) =>
    request<{ project: ProjectDetail }>(`/api/projects/${id}/reopen`, {
      method: 'POST',
    }),

  deleteProject: (id: number) =>
    request<{ ok: boolean }>(`/api/projects/${id}`, {
      method: 'DELETE',
    }),

  createTransaction: (projectId: number, payload: Record<string, unknown>) =>
    request<{ project: ProjectDetail }>(`/api/projects/${projectId}/transactions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTransaction: (txId: number, payload: Record<string, unknown>) =>
    request<{ project: ProjectDetail }>(`/api/transactions/${txId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  deleteTransaction: (txId: number) =>
    request<{ project: ProjectDetail }>(`/api/transactions/${txId}`, {
      method: 'DELETE',
    }),

  previewExcelImport: (file: File, fallbackYearBe: number) => {
    const form = new FormData();
    form.append('file', file);
    form.append('fallback_year_be', String(fallbackYearBe));
    return request<{ projects: ExcelImportPreviewProject[]; file_name: string }>('/api/excel/preview', {
      method: 'POST',
      body: form,
    });
  },

  confirmExcelImport: (projects: ExcelImportPreviewProject[], override_year_be?: number) =>
    request<{ ok: boolean; imported_projects: number; imported_transactions: number }>(
      '/api/excel/confirm-import',
      {
        method: 'POST',
        body: JSON.stringify({ projects, override_year_be }),
      }
    ),

  restoreBackup: (jsonData: unknown) =>
    request<{ ok: boolean; restored_projects: number }>('/api/backup/restore', {
      method: 'POST',
      body: JSON.stringify(jsonData),
    }),
};
