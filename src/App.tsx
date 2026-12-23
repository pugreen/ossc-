import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banknote,
  BellRing,
  CalendarRange,
  FileSpreadsheet,
  FolderKanban,
  KeyRound,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
  FlaskConical,
} from 'lucide-react';
import { api, setUnauthorizedHandler } from './api';
import type { DashboardData, FiscalYearSummary, StaffUser } from './types';
import { formatThaiDate } from './utils/format';
import { AlertBanner } from './components/AlertBanner';
import { LoginPage } from './components/LoginPage';
import { ProjectFormModal } from './components/ProjectFormModal';
import { StaffAccountModal } from './components/StaffAccountModal';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { AlertsPage } from './pages/AlertsPage';
import { DisbursementAlertsPage } from './pages/DisbursementAlertsPage';
import { FiscalYearsPage } from './pages/FiscalYearsPage';
import { ExcelPage } from './pages/ExcelPage';

type NavTab = 'dashboard' | 'projects' | 'alerts' | 'disbursement-alerts' | 'fiscal-years' | 'excel';

export function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const [nav, setNav] = useState<NavTab>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [fiscalYears, setFiscalYears] = useState<FiscalYearSummary[]>([]);
  const [selectedYear, setSelectedYear] = useState<number>(2569);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const notifiedOnceRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 4000);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setCurrentUser(null);
      setDashboard(null);
    });
    api
      .getMe()
      .then((res) => {
        if (res.authenticated && res.user) {
          setCurrentUser(res.user);
        }
      })
      .catch(() => {})
      .finally(() => setAuthChecking(false));
    return () => setUnauthorizedHandler(null);
  }, []);

  const refreshAll = useCallback(async (yearOverride?: number) => {
    if (!currentUser) return;
    try {
      const fyRes = await api.getFiscalYears();
      setFiscalYears(fyRes.fiscal_years);

      const targetYear =
        yearOverride ??
        (fyRes.fiscal_years.some((f) => f.year_be === selectedYear)
          ? selectedYear
          : fyRes.fiscal_years[0]?.year_be ?? 2569);

      if (targetYear !== selectedYear) {
        setSelectedYear(targetYear);
      }

      const dash = await api.getDashboard(targetYear);
      setDashboard(dash);

      // Fire one-time desktop browser notification if enabled and there are active 1-month warnings
      if (
        !notifiedOnceRef.current &&
        dash.settings.browser_notifications &&
        dash.all_alerts.warning_1m.length > 0 &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        notifiedOnceRef.current = true;
        new Notification('แจ้งเตือนก่อนปิดโครงการล่วงหน้า 1 เดือน', {
          body: `มี ${dash.all_alerts.warning_1m.length} โครงการใกล้ปิดงบประมาณ กรุณาตรวจสอบและเร่งเบิกจ่าย`,
        });
      }
    } catch (err) {
      showToast((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [currentUser, selectedYear, showToast]);

  useEffect(() => {
    if (currentUser) {
      setLoading(true);
      refreshAll();
    }
  }, [currentUser, selectedYear]);

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setCurrentUser(null);
    setDashboard(null);
    setSelectedProjectId(null);
    setNav('dashboard');
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#0D3B36] flex items-center justify-center text-teal-100 text-sm">
        กำลังตรวจสอบสิทธิ์การเข้าใช้งาน...
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginPage
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          showToast(`ยินดีต้อนรับ ${user.display_name}`);
        }}
      />
    );
  }

  const handleOpenProject = (id: number) => {
    setSelectedProjectId(id);
    setNav('projects');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateProject = async (payload: Record<string, unknown>) => {
    const res = await api.createProject(payload);
    await refreshAll(res.project.fiscal_year_be);
    setSelectedProjectId(res.project.id);
    setNav('projects');
    showToast(`สร้างโครงการ "${res.project.name}" เรียบร้อยแล้ว`);
  };

  const alertBadgeCount = dashboard?.all_alerts.total_active_alerts ?? 0;
  const disbursementCount = dashboard?.disbursement_alerts?.items.length ?? 0;
  const disbursementUrgent =
    (dashboard?.disbursement_alerts?.overdue_count ?? 0) + (dashboard?.disbursement_alerts?.urgent_count ?? 0);

  const navItems: { key: NavTab; label: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    { key: 'dashboard', label: 'ภาพรวมงบประมาณ', icon: LayoutDashboard },
    { key: 'projects', label: 'บัญชีคุมยอดโครงการ', icon: FolderKanban },
    { key: 'disbursement-alerts', label: 'แจ้งเตือนการเบิกเงิน', icon: Banknote, badge: disbursementCount },
    { key: 'alerts', label: 'แจ้งเตือนปิดโครงการ', icon: BellRing, badge: alertBadgeCount },
    { key: 'fiscal-years', label: 'จัดการปีงบฯ / ปรับโครง', icon: CalendarRange },
    { key: 'excel', label: 'นำเข้า / ส่งออก Excel', icon: FileSpreadsheet },
  ];

  return (
    <div className="min-h-screen flex bg-[#F4F7F6] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0D3B36] text-white shadow-xl z-30">
        <div className="px-5 py-5 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/20 border border-teal-400/30 text-teal-200">
              <Landmark className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="font-bold text-base leading-tight tracking-tight">ระบบตัดงบประมาณ</div>
              <div className="text-[11px] text-teal-200/80 truncate">บัญชีคุมยอด • สสจ.นนทบุรี</div>
            </div>
          </div>
        </div>

        {/* Fiscal Year Switcher in Sidebar */}
        <div className="px-4 py-4 border-b border-white/10">
          <label className="block text-[11px] font-medium text-teal-200/80 mb-1.5">
            ปีงบประมาณที่กำลังดู
          </label>
          <select
            value={selectedYear}
            onChange={(e) => {
              const yr = parseInt(e.target.value, 10);
              setSelectedYear(yr);
              setSelectedProjectId(null);
            }}
            className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-teal-400 cursor-pointer"
          >
            {fiscalYears.map((fy) => (
              <option key={fy.year_be} value={fy.year_be} className="text-slate-900">
                ปีงบประมาณ {fy.year_be} ({fy.project_count} โครงการ)
              </option>
            ))}
          </select>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = nav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setNav(item.key);
                  setSelectedProjectId(null);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-teal-600/90 text-white shadow-sm'
                    : 'text-teal-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-900 tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Sidebar Footer Date & Staff Status */}
        <div className="px-4 py-3.5 border-t border-white/10 text-[11px] text-teal-200/80 space-y-2.5">
          <div className="space-y-1">
            <div>
              วันที่ระบบ:{' '}
              <span className="text-white font-semibold">
                {dashboard ? formatThaiDate(dashboard.effective_today) : '...'}
              </span>
            </div>
            {dashboard?.settings.simulated_date ? (
              <div className="inline-flex items-center gap-1 rounded-md bg-amber-400/20 px-2 py-0.5 text-amber-200 font-semibold">
                <FlaskConical className="w-3 h-3" /> กำลังจำลองวันที่
              </div>
            ) : (
              <div>แจ้งเตือนก่อนปิดงบล่วงหน้า {dashboard?.settings.alert_days_before_close ?? 30} วันทุกปี</div>
            )}
          </div>

          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="text-left min-w-0 hover:text-white transition-colors cursor-pointer"
              title="จัดการบัญชีเจ้าหน้าที่และรหัสผ่าน"
            >
              <div className="text-white font-semibold truncate">{currentUser.display_name}</div>
              <div className="text-[10px] text-teal-200/75 flex items-center gap-1">
                <KeyRound className="w-2.5 h-2.5" /> @{currentUser.username}
              </div>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="ออกจากระบบ"
              className="rounded-lg p-1.5 bg-white/10 text-teal-100 hover:bg-rose-500/80 hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-[#0D3B36] text-white flex flex-col z-10 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="font-bold">ระบบตัดงบประมาณ</div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(parseInt(e.target.value, 10));
                setSelectedProjectId(null);
              }}
              className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-sm font-semibold text-white"
            >
              {fiscalYears.map((fy) => (
                <option key={fy.year_be} value={fy.year_be} className="text-slate-900">
                  ปีงบประมาณ {fy.year_be} ({fy.project_count} โครงการ)
                </option>
              ))}
            </select>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = nav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setNav(item.key);
                      setSelectedProjectId(null);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active ? 'bg-teal-600 text-white' : 'text-teal-100/80 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.badge && item.badge > 0 ? (
                      <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[11px] font-bold text-slate-900">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar (Mobile + Quick Status) */}
        <header className="no-print sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="เปิดเมนู"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-slate-600 truncate">
              <span className="font-semibold text-slate-900">ปีงบประมาณ {selectedYear}</span>
              {dashboard?.settings.simulated_date && (
                <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  <FlaskConical className="w-3 h-3" />
                  จำลองวันที่: {formatThaiDate(dashboard.effective_today)}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNav('disbursement-alerts');
                setSelectedProjectId(null);
              }}
              className={`relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                nav === 'disbursement-alerts'
                  ? 'border-teal-600 bg-teal-50 text-teal-900'
                  : disbursementUrgent > 0
                    ? 'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100'
                    : disbursementCount > 0
                      ? 'border-teal-200 bg-teal-50/70 text-teal-900 hover:bg-teal-100'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Banknote
                className={`w-4 h-4 ${
                  disbursementUrgent > 0
                    ? 'text-rose-600'
                    : disbursementCount > 0
                      ? 'text-teal-700'
                      : 'text-slate-400'
                }`}
              />
              <span>แจ้งเตือนการเบิกเงิน</span>
              {disbursementCount > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums ${
                    disbursementUrgent > 0 ? 'bg-rose-600' : 'bg-teal-700'
                  }`}
                >
                  {disbursementCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setNav('alerts');
                setSelectedProjectId(null);
              }}
              className={`relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                nav === 'alerts'
                  ? 'border-amber-500 bg-amber-100 text-amber-950'
                  : alertBadgeCount > 0
                    ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <BellRing className={`w-4 h-4 ${alertBadgeCount > 0 ? 'text-amber-600' : 'text-slate-400'}`} />
              <span className="hidden sm:inline">แจ้งเตือนปิดงบ</span>
              {alertBadgeCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums">
                  {alertBadgeCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              title="จัดการบัญชีเจ้าหน้าที่ / เปลี่ยนรหัสผ่าน"
            >
              <KeyRound className="w-3.5 h-3.5 text-teal-700" />
              <span>{currentUser.username}</span>
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors cursor-pointer"
              title="ออกจากระบบ"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">ออก</span>
            </button>
          </div>
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">
          {/* Global Sticky 1-Month Closing Alert Banner (shown outside alert pages) */}
          {dashboard && nav !== 'alerts' && nav !== 'disbursement-alerts' && (
            <AlertBanner
              overdue={dashboard.all_alerts.overdue}
              warning1m={dashboard.all_alerts.warning_1m}
              atRiskBudget={dashboard.all_alerts.at_risk_budget}
              onOpenAlerts={() => {
                setNav('alerts');
                setSelectedProjectId(null);
              }}
            />
          )}

          {loading && !dashboard ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-16 text-center text-slate-500">
              กำลังโหลดข้อมูลระบบตัดงบประมาณ...
            </div>
          ) : selectedProjectId !== null ? (
            <ProjectDetailPage
              projectId={selectedProjectId}
              onBack={() => setSelectedProjectId(null)}
              onChanged={() => refreshAll()}
              onNotify={showToast}
            />
          ) : nav === 'dashboard' && dashboard ? (
            <DashboardPage
              data={dashboard}
              onSelectProject={handleOpenProject}
              onCreateProject={() => setCreateProjectOpen(true)}
              onGoToProjects={() => setNav('projects')}
              onGoToAlerts={() => setNav('alerts')}
              onGoToDisbursementAlerts={() => setNav('disbursement-alerts')}
              onGoToFiscalYears={() => setNav('fiscal-years')}
            />
          ) : nav === 'projects' && dashboard ? (
            <ProjectsPage
              yearBe={selectedYear}
              projects={dashboard.projects}
              onSelectProject={handleOpenProject}
              onCreateProject={() => setCreateProjectOpen(true)}
            />
          ) : nav === 'disbursement-alerts' ? (
            <DisbursementAlertsPage
              onSelectProject={handleOpenProject}
              onChanged={() => refreshAll()}
              onNotify={showToast}
            />
          ) : nav === 'alerts' ? (
            <AlertsPage
              onSelectProject={handleOpenProject}
              onChanged={() => refreshAll()}
              onNotify={showToast}
            />
          ) : nav === 'fiscal-years' ? (
            <FiscalYearsPage
              fiscalYears={fiscalYears}
              isAdmin={currentUser.role === 'admin'}
              onSelectYear={(yr) => {
                setSelectedYear(yr);
                setNav('dashboard');
              }}
              onChanged={() => refreshAll()}
              onNotify={showToast}
            />
          ) : (
            <ExcelPage
              fiscalYears={fiscalYears}
              currentYearBe={selectedYear}
              onChanged={() => refreshAll()}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {/* Create Project Modal */}
      <ProjectFormModal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        defaultFiscalYearBe={selectedYear}
        onSave={handleCreateProject}
      />

      {/* Staff Account / Change Password Modal */}
      <StaffAccountModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        currentUser={currentUser}
        onNotify={showToast}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-3 text-sm font-medium shadow-xl border border-slate-700 animate-fade-in">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
