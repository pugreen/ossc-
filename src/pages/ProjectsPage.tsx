import { useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  FileSpreadsheet,
  Filter,
  Plus,
  Search,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import type { Project } from '../types';
import { formatBaht, formatThaiDate, getAlertStyle } from '../utils/format';

interface ProjectsPageProps {
  yearBe: number;
  projects: Project[];
  onSelectProject: (id: number) => void;
  onCreateProject: () => void;
}

export function ProjectsPage({
  yearBe,
  projects,
  onSelectProject,
  onCreateProject,
}: ProjectsPageProps) {
  const [search, setSearch] = useState('');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'attention' | 'pending' | 'active' | 'closed'>('all');

  const agencies = useMemo(() => Array.from(new Set(projects.map((p) => p.agency))), [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (agencyFilter !== 'all' && p.agency !== agencyFilter) return false;
      if (statusFilter === 'attention' && !['overdue', 'urgent', 'warning'].includes(p.alert.level)) return false;
      if (statusFilter === 'pending' && p.allocation_status !== 'pending') return false;
      if (statusFilter === 'active' && p.project_status !== 'active') return false;
      if (statusFilter === 'closed' && p.project_status !== 'closed') return false;
      if (q) {
        return (
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.agency.toLowerCase().includes(q) ||
          p.plan_group.toLowerCase().includes(q) ||
          p.fund_source.toLowerCase().includes(q) ||
          p.notes.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [projects, search, agencyFilter, statusFilter]);

  const totalAllocated = filtered.reduce((s, p) => s + p.allocated_budget, 0);
  const totalDisbursed = filtered.reduce((s, p) => s + p.total_disbursed, 0);
  const totalRemaining = filtered.reduce((s, p) => s + p.remaining_budget, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">บัญชีคุมยอดรายโครงการ (ปีงบประมาณ {yearBe})</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            คลิกที่โครงการเพื่อเปิดตารางตัดงบประมาณ ก่อหนี้ผูกพัน เบิกจ่าย และพิมพ์ใบคุมยอด
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/excel/export/year/${yearBe}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            ส่งออก Excel ทั้งปี
          </a>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            เพิ่มโครงการใหม่
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อโครงการ, รหัส, แหล่งงบ, หมายเหตุ..."
              className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-4 relative">
            <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <select
              value={agencyFilter}
              onChange={(e) => setAgencyFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-teal-600 focus:outline-none"
            >
              <option value="all">ทุกหน่วยงานเจ้าของงบ</option>
              {agencies.map((ag) => (
                <option key={ag} value={ag}>
                  {ag}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 relative">
            <Filter className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 py-2 text-sm focus:border-teal-600 focus:outline-none"
            >
              <option value="all">ทุกสถานะ ({projects.length})</option>
              <option value="active">กำลังดำเนินการ</option>
              <option value="attention">ใกล้ปิดงบ / เลยกำหนด</option>
              <option value="pending">รอจัดสรรจริง</option>
              <option value="closed">ปิดโครงการแล้ว</option>
            </select>
          </div>
        </div>

        {/* Filter Summary Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
          <span>
            แสดงผล <b className="text-slate-900">{filtered.length}</b> โครงการ
          </span>
          <div className="flex flex-wrap gap-4 tabular-nums">
            <span>
              จัดสรรรวม: <b className="text-slate-900">{formatBaht(totalAllocated)} ฿</b>
            </span>
            <span>
              เบิกจ่ายรวม: <b className="text-sky-700">{formatBaht(totalDisbursed)} ฿</b>
            </span>
            <span>
              คงเหลือรวม: <b className="text-emerald-700">{formatBaht(totalRemaining)} ฿</b>
            </span>
          </div>
        </div>
      </div>

      {/* Project Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((p) => {
          const alertSt = getAlertStyle(p.alert.level);
          return (
            <div
              key={p.id}
              onClick={() => onSelectProject(p.id)}
              className="group rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs hover:shadow-md hover:border-teal-300 transition-all cursor-pointer flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {p.code && (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        {p.code}
                      </span>
                    )}
                    {p.allocation_status === 'pending' && (
                      <span className="rounded-md bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
                        รอจัดสรรจริง
                      </span>
                    )}
                    {p.carryover_type === 'same' && (
                      <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">
                        คงโครงเดิม
                      </span>
                    )}
                    {p.carryover_type === 'modified' && (
                      <span className="rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                        ปรับโครงสร้างใหม่
                      </span>
                    )}
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium shrink-0 ${alertSt.bg} ${alertSt.text} ${alertSt.border}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${alertSt.dot}`} />
                    {alertSt.label}
                  </span>
                </div>

                <h3 className="mt-2.5 text-base font-semibold text-slate-900 group-hover:text-teal-800 leading-snug">
                  {p.name}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {p.agency} • {p.fund_source}
                </p>

                {p.allocation_note && (
                  <p className="mt-2 rounded-lg bg-amber-50/70 border border-amber-200/60 px-2.5 py-1 text-xs text-amber-800">
                    {p.allocation_note}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                {/* Progress */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-500">เบิกจ่ายแล้ว ({p.transaction_count} รายการ)</span>
                    <span className="font-semibold text-slate-700 tabular-nums">
                      {p.disbursement_pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        p.disbursement_pct >= 90
                          ? 'bg-emerald-600'
                          : p.disbursement_pct >= 30
                            ? 'bg-teal-600'
                            : 'bg-amber-500'
                      }`}
                      style={{ width: `${Math.min(100, p.disbursement_pct)}%` }}
                    />
                  </div>
                </div>

                {/* Financials */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs tabular-nums">
                  <div>
                    <div className="text-slate-500">จัดสรร</div>
                    <div className="font-semibold text-slate-900 mt-0.5">{formatBaht(p.allocated_budget)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">เบิกจ่าย</div>
                    <div className="font-semibold text-sky-700 mt-0.5">{formatBaht(p.total_disbursed)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-slate-500">คงเหลือ</div>
                    <div className="font-bold text-emerald-700 mt-0.5">{formatBaht(p.remaining_budget)}</div>
                  </div>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5" />
                      ปิดงบ {formatThaiDate(p.close_date)}
                    </span>
                    {p.sub_allocation_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-teal-700 font-medium">
                        <Layers className="w-3.5 h-3.5" />
                        {p.sub_allocation_count} หน่วยย่อย
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-0.5 font-medium text-teal-700 group-hover:translate-x-0.5 transition-transform">
                    เปิดบัญชีคุมยอด <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="md:col-span-2 rounded-2xl bg-white border border-dashed border-slate-300 p-12 text-center">
            <p className="text-slate-500 mb-3">ไม่พบโครงการที่ตรงกับเงื่อนไขการค้นหา</p>
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              เพิ่มโครงการใหม่ในปีงบประมาณ {yearBe}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
