import {
  ArrowRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FolderKanban,
  Plus,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { DashboardData, Project } from '../types';
import { formatBaht, formatCompactBaht, formatFiscalPeriod, formatThaiDate, getAlertStyle } from '../utils/format';

interface DashboardPageProps {
  data: DashboardData;
  onSelectProject: (id: number) => void;
  onCreateProject: () => void;
  onGoToProjects: () => void;
  onGoToAlerts: () => void;
  onGoToDisbursementAlerts: () => void;
  onGoToFiscalYears: () => void;
}

export function DashboardPage({
  data,
  onSelectProject,
  onCreateProject,
  onGoToProjects,
  onGoToAlerts,
  onGoToDisbursementAlerts,
  onGoToFiscalYears,
}: DashboardPageProps) {
  const fy = data.fiscal_year;
  const maxMonthVal = Math.max(1, ...data.monthly_series.map((m) => m.disbursed));
  const topProjects = [...data.projects]
    .sort((a, b) => b.allocated_budget - a.allocated_budget)
    .slice(0, 7);

  if (!fy) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
        <p className="text-slate-600 mb-4">ยังไม่มีปีงบประมาณในระบบ</p>
        <button
          type="button"
          onClick={onGoToFiscalYears}
          className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
        >
          สร้างปีงบประมาณใหม่
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">
              ภาพรวมงบประมาณ ปี {fy.year_be}
            </h1>
            <span className="rounded-full bg-teal-50 border border-teal-200 px-3 py-0.5 text-xs font-medium text-teal-800">
              {formatFiscalPeriod(fy.year_be)}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            {data.settings.organization_name} • ทั้งหมด {fy.project_count} โครงการ (เปิดดำเนินการ {fy.active_project_count} / ปิดแล้ว {fy.closed_project_count})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/excel/export/year/${fy.year_be}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-xs transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            ส่งออก Excel ปี {fy.year_be}
          </a>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            เพิ่มโครงการใหม่
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1 */}
        <div className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">งบประมาณได้รับจัดสรรรวม</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-slate-900 tabular-nums">
            {formatBaht(fy.total_allocated)}
            <span className="text-xs font-normal text-slate-500 ml-1">บาท</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
            <span>ยอดในแผน: {formatBaht(fy.total_planned)}</span>
            {fy.total_pending_allocation > 0 && (
              <span className="text-violet-700 font-medium">
                รอจัดสรร {formatCompactBaht(fy.total_pending_allocation)}
              </span>
            )}
          </div>
        </div>

        {/* Card 2 */}
        <div className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">เบิกจ่ายจริงสะสม</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-sky-800 tabular-nums">
            {formatBaht(fy.total_disbursed)}
            <span className="text-xs font-normal text-slate-500 ml-1">บาท</span>
          </div>
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500">อัตราการเบิกจ่าย</span>
              <span className="font-semibold text-sky-700 tabular-nums">{fy.disbursement_pct.toFixed(1)}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-500"
                style={{ width: `${Math.min(100, fy.disbursement_pct)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Card 3 */}
        <div className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">คงเหลือสุทธิ (รอตัดงบ)</span>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-bold text-emerald-800 tabular-nums">
            {formatBaht(fy.total_remaining)}
            <span className="text-xs font-normal text-slate-500 ml-1">บาท</span>
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between">
            <span>ก่อหนี้/ผูกพันรวม</span>
            <span className="font-medium text-amber-700 tabular-nums">
              {formatBaht(fy.total_committed)} บาท
            </span>
          </div>
        </div>

        {/* Card 4 */}
        <div
          onClick={onGoToAlerts}
          className={`rounded-2xl border p-5 shadow-xs cursor-pointer transition-all hover:shadow-md ${
            data.all_alerts.total_active_alerts > 0
              ? 'bg-amber-50/70 border-amber-300'
              : 'bg-white border-slate-200/90'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">สถานะแจ้งเตือนปิดโครงการ (ทุกปี)</span>
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                data.all_alerts.total_active_alerts > 0
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                data.all_alerts.total_active_alerts > 0 ? 'text-rose-700' : 'text-slate-900'
              }`}
            >
              {data.all_alerts.total_active_alerts}
            </span>
            <span className="text-xs text-slate-600">โครงการต้องติดตามด่วน</span>
          </div>
          <div className="mt-2 text-xs text-slate-600 flex items-center justify-between">
            <span>
              เตือน 1 เดือน: <b>{data.all_alerts.warning_1m.length}</b> • ค้างปิด: <b>{data.all_alerts.overdue.length}</b>
            </span>
            <span className="text-teal-700 font-medium inline-flex items-center">
              ดูรายละเอียด <ArrowRight className="w-3 h-3 ml-0.5" />
            </span>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 12-Month Fiscal Spending Bar Chart */}
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                แนวโน้มการเบิกจ่ายรายเดือน (ปีงบประมาณ {fy.year_be})
              </h2>
              <p className="text-xs text-slate-500">
                รอบปีงบประมาณ ต.ค. – ก.ย. (แถบสีส้มคือช่วงแจ้งเตือนล่วงหน้า 1 เดือนก่อนปิดงบ 30 ก.ย.)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-teal-600" /> เบิกจ่ายปกติ
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> ช่วงเตือนปิดงบ (ส.ค.–ก.ย.)
              </span>
            </div>
          </div>

          <div className="flex items-end gap-1.5 sm:gap-2.5 h-64 pt-6 pb-2 border-b border-slate-100">
            {data.monthly_series.map((m) => {
              const heightPct = m.disbursed > 0 ? Math.max(3, Math.round((m.disbursed / maxMonthVal) * 100)) : 1.5;
              return (
                <div key={m.fiscal_ym} className="flex-1 flex flex-col items-center h-full justify-end group relative">
                  {m.disbursed > 0 && (
                    <div className="opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2 py-1 text-[11px] font-medium text-white shadow-md z-10 tabular-nums">
                      {m.month_full}: {formatBaht(m.disbursed)} ฿
                    </div>
                  )}
                  <span className="text-[10px] text-slate-500 tabular-nums mb-1 hidden sm:block">
                    {m.disbursed > 0 ? formatCompactBaht(m.disbursed) : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full max-w-[34px] rounded-t-lg transition-all duration-300 ${
                        m.disbursed === 0
                          ? 'bg-slate-100'
                          : m.is_alert_month
                            ? 'bg-gradient-to-t from-amber-500 to-orange-400 group-hover:from-amber-600'
                            : 'bg-gradient-to-t from-teal-700 to-teal-500 group-hover:from-teal-800'
                      }`}
                    />
                  </div>
                  <span
                    className={`mt-2 text-[10px] sm:text-[11px] font-medium whitespace-nowrap ${
                      m.is_close_month
                        ? 'text-rose-700 font-bold'
                        : m.is_alert_month
                          ? 'text-amber-700'
                          : 'text-slate-500'
                    }`}
                  >
                    {m.month_short.split(' ')[0]}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-50/80 border border-slate-100 p-3 text-xs">
            <div>
              <span className="text-slate-500 block">เดือนปิดปีงบประมาณ</span>
              <span className="font-semibold text-rose-700">30 กันยายน {fy.year_be}</span>
            </div>
            <div>
              <span className="text-slate-500 block">เริ่มเตือนล่วงหน้า 1 เดือน</span>
              <span className="font-semibold text-amber-700">31 สิงหาคม {fy.year_be}</span>
            </div>
            <div className="text-right">
              <span className="text-slate-500 block">เดือนเบิกจ่ายสูงสุด</span>
              <span className="font-semibold text-teal-800 tabular-nums">
                {(() => {
                  const peak = [...data.monthly_series].sort((a, b) => b.disbursed - a.disbursed)[0];
                  return peak && peak.disbursed > 0 ? `${peak.month_short} (${formatCompactBaht(peak.disbursed)})` : '—';
                })()}
              </span>
            </div>
          </div>
        </div>

        {/* Top Projects Progress & Agency Breakdown */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-semibold text-slate-900">สัดส่วนเบิกจ่ายโครงการหลัก</h2>
              <button
                type="button"
                onClick={onGoToProjects}
                className="text-xs font-medium text-teal-700 hover:text-teal-900 cursor-pointer"
              >
                ดูทั้งหมด ({data.projects.length})
              </button>
            </div>
            <div className="space-y-3">
              {topProjects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => onSelectProject(p.id)}
                  className="group cursor-pointer rounded-xl p-2 -mx-2 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-medium text-slate-800 truncate group-hover:text-teal-800">
                      {p.name}
                    </span>
                    <span className="font-semibold text-slate-700 tabular-nums shrink-0">
                      {p.disbursement_pct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        p.disbursement_pct >= 90
                          ? 'bg-emerald-600'
                          : p.disbursement_pct >= 40
                            ? 'bg-teal-600'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, p.disbursement_pct)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    <span>เบิก {formatBaht(p.total_disbursed)}</span>
                    <span>คงเหลือ {formatBaht(p.remaining_budget)} ฿</span>
                  </div>
                </div>
              ))}
              {topProjects.length === 0 && (
                <p className="text-sm text-slate-400 text-center py-6">ยังไม่มีโครงการในปีงบประมาณนี้</p>
              )}
            </div>
          </div>

          {data.agency_breakdown.length > 0 && (
            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-500 mb-2">สรุปแยกตามหน่วยงานเจ้าของงบ</div>
              <div className="space-y-1.5">
                {data.agency_breakdown.map((ag) => (
                  <div key={ag.agency} className="flex items-center justify-between text-xs">
                    <span className="text-slate-700 truncate pr-2">
                      {ag.agency} <span className="text-slate-400">({ag.count})</span>
                    </span>
                    <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                      {formatBaht(ag.allocated)} ฿
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Right-side Quick Widget: แจ้งเตือนการเบิกเงิน (30 วันจากวันก่อหนี้) */}
          {data.disbursement_alerts && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-teal-700" />
                  แจ้งเตือนการเบิกเงิน (30 วันจากวันก่อหนี้)
                </span>
                <button
                  type="button"
                  onClick={onGoToDisbursementAlerts}
                  className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                >
                  ดูทั้งหมด ({data.disbursement_alerts.items.length})
                </button>
              </div>
              {data.disbursement_alerts.items.length === 0 ? (
                <p className="text-xs text-slate-400">ไม่มีรายการก่อหนี้/ยืมเงินค้างเบิกจ่าย</p>
              ) : (
                <div className="space-y-1.5">
                  {data.disbursement_alerts.items.slice(0, 3).map((item) => (
                    <div
                      key={item.transaction_id}
                      onClick={onGoToDisbursementAlerts}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/70 hover:bg-amber-50/50 hover:border-amber-200 px-3 py-2 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-800 truncate">{item.description}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            item.alert_level === 'overdue'
                              ? 'bg-rose-100 text-rose-700'
                              : item.alert_level === 'urgent'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {item.days_remaining < 0
                            ? `เกิน ${Math.abs(item.days_remaining)} วัน`
                            : `เหลือ ${item.days_remaining} วัน`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        <span className="truncate pr-2">ครบกำหนด {formatThaiDate(item.due_date)}</span>
                        {item.is_unknown_amount ? (
                          <span className="font-semibold text-violet-700 shrink-0">ยังไม่ทราบวงเงิน</span>
                        ) : (
                          <span className="font-semibold text-amber-800 shrink-0">
                            {formatBaht(item.pending_amount)} ฿
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Quick Project Ledger Table */}
      <div className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              รายการบัญชีคุมยอดโครงการ ปีงบประมาณ {fy.year_be}
            </h2>
          </div>
          <button
            type="button"
            onClick={onGoToProjects}
            className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
          >
            ค้นหา / กรองแบบละเอียด →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50/80 text-left text-xs font-semibold text-slate-600 border-b border-slate-100">
                <th className="py-3 px-4">แผนงาน / โครงการ</th>
                <th className="py-3 px-3 text-right">งบจัดสรร</th>
                <th className="py-3 px-3 text-right">เบิกจ่ายแล้ว</th>
                <th className="py-3 px-3 text-right">คงเหลือ</th>
                <th className="py-3 px-3 text-center">วันปิดโครงการ</th>
                <th className="py-3 px-4 text-right">สถานะ / แจ้งเตือน</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.projects.map((p: Project) => {
                const st = getAlertStyle(p.alert.level);
                return (
                  <tr
                    key={p.id}
                    onClick={() => onSelectProject(p.id)}
                    className="hover:bg-teal-50/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 max-w-md">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-slate-900 line-clamp-1">{p.name}</span>
                        {p.allocation_status === 'pending' && (
                          <span className="shrink-0 rounded-md bg-violet-100 px-1.5 py-0.5 text-[10px] font-semibold text-violet-800">
                            รอจัดสรร
                          </span>
                        )}
                        {p.sub_allocation_count > 0 && (
                          <span className="shrink-0 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                            {p.sub_allocation_count} หน่วยย่อย
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {p.agency} {p.total_unpaid_committed > 0 ? `• รอเบิกจ่าย ${formatBaht(p.total_unpaid_committed)} ฿` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-medium text-slate-900 tabular-nums whitespace-nowrap">
                      {formatBaht(p.allocated_budget)}
                    </td>
                    <td className="py-3 px-3 text-right text-sky-700 font-medium tabular-nums whitespace-nowrap">
                      {formatBaht(p.total_disbursed)}
                      <div className="text-[11px] text-slate-400">{p.disbursement_pct.toFixed(1)}%</div>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                      {formatBaht(p.remaining_budget)}
                    </td>
                    <td className="py-3 px-3 text-center text-xs text-slate-600 whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {formatThaiDate(p.close_date)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${st.bg} ${st.text} ${st.border}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {p.alert.level === 'overdue'
                          ? `เลยกำหนด ${Math.abs(p.alert.days_remaining)} วัน`
                          : p.alert.level === 'closed'
                            ? 'ปิดโครงการแล้ว'
                            : `เหลือ ${p.alert.days_remaining} วัน`}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
