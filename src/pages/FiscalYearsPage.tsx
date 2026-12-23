import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  Copy,
  Edit3,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '../api';
import type { FiscalYearSummary, Project, RolloverItemPayload } from '../types';
import { formatBaht, formatFiscalPeriod } from '../utils/format';
import { DeleteFiscalYearModal } from '../components/DeleteFiscalYearModal';

interface FiscalYearsPageProps {
  fiscalYears: FiscalYearSummary[];
  isAdmin: boolean;
  onSelectYear: (yearBe: number) => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}

interface WizardRow extends RolloverItemPayload {
  uid: string;
  original_budget?: number;
  sub_count?: number;
}

export function FiscalYearsPage({
  fiscalYears,
  isAdmin,
  onSelectYear,
  onChanged,
  onNotify,
}: FiscalYearsPageProps) {
  const maxYear = fiscalYears.length > 0 ? Math.max(...fiscalYears.map((f) => f.year_be)) : 2569;

  const [wizardOpen, setWizardOpen] = useState(false);
  const [deleteTargetFy, setDeleteTargetFy] = useState<FiscalYearSummary | null>(null);
  const [targetYear, setTargetYear] = useState(maxYear + 1);
  const [sourceYear, setSourceYear] = useState<string>(String(fiscalYears.find((f) => f.year_be === 2569)?.year_be || maxYear));
  const [yearNotes, setYearNotes] = useState('');
  const [rows, setRows] = useState<WizardRow[]>([]);
  const [loadingSource, setLoadingSource] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const loadSourceProjects = async (src: string, tgtYear: number) => {
    if (src === 'blank') {
      setRows([]);
      return;
    }
    setLoadingSource(true);
    try {
      const res = await api.getProjects({ year: parseInt(src, 10) });
      const tgtClose = `${tgtYear - 543}-09-30`;
      setRows(
        res.projects.map((p: Project) => ({
          uid: `src-${p.id}`,
          source_project_id: p.id,
          mode: 'same',
          name: p.name,
          agency: p.agency,
          plan_group: `แผนงานคบส.จังหวัดนนทบุรี ปี ${tgtYear}`,
          fund_source: p.fund_source,
          deduction_mode: p.deduction_mode,
          planned_budget: p.planned_budget,
          allocated_budget: p.allocated_budget,
          allocation_status: 'allocated',
          allocation_note: '',
          close_date: tgtClose,
          is_recurring: p.is_recurring,
          notes: p.notes,
          copy_sub_allocations: p.sub_allocation_count > 0,
          original_budget: p.allocated_budget,
          sub_count: p.sub_allocation_count,
        }))
      );
    } finally {
      setLoadingSource(false);
    }
  };

  useEffect(() => {
    if (wizardOpen) {
      loadSourceProjects(sourceYear, targetYear);
    }
  }, [wizardOpen, sourceYear]);

  const updateRow = (uid: string, patch: Partial<WizardRow>) => {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  };

  const addNewRow = () => {
    const tgtClose = `${targetYear - 543}-09-30`;
    setRows((prev) => [
      ...prev,
      {
        uid: `new-${Date.now()}`,
        mode: 'new',
        name: '',
        agency: 'สำนักงานคณะกรรมการอาหารและยา',
        plan_group: `แผนงานคบส.จังหวัดนนทบุรี ปี ${targetYear}`,
        fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
        deduction_mode: 'ตัดเอง',
        planned_budget: 0,
        allocated_budget: 0,
        allocation_status: 'allocated',
        allocation_note: '',
        close_date: tgtClose,
        is_recurring: true,
        notes: '',
        copy_sub_allocations: false,
      },
    ]);
  };

  const activeRows = rows.filter((r) => r.mode !== 'drop' && r.name.trim());
  const totalNewBudget = activeRows.reduce((s, r) => s + (Number(r.allocated_budget) || 0), 0);
  const countSame = rows.filter((r) => r.mode === 'same').length;
  const countMod = rows.filter((r) => r.mode === 'modified').length;
  const countNew = rows.filter((r) => r.mode === 'new' && r.name.trim()).length;
  const countDrop = rows.filter((r) => r.mode === 'drop').length;

  const handleConfirmRollover = async () => {
    if (!targetYear || targetYear < 2550) return;
    setSubmitting(true);
    try {
      const payload: RolloverItemPayload[] = rows.map((r) => ({
        source_project_id: r.source_project_id,
        mode: r.mode,
        name: r.name,
        agency: r.agency,
        plan_group: r.plan_group,
        fund_source: r.fund_source,
        deduction_mode: r.deduction_mode,
        planned_budget: Number(r.planned_budget) || Number(r.allocated_budget) || 0,
        allocated_budget: Number(r.allocated_budget) || 0,
        allocation_status: r.allocation_status,
        allocation_note: r.allocation_note,
        close_date: `${targetYear - 543}-09-30`,
        is_recurring: r.is_recurring,
        notes: r.notes,
        copy_sub_allocations: r.copy_sub_allocations,
      }));

      const res = await api.rolloverFiscalYear(targetYear, payload, yearNotes);
      onChanged();
      onSelectYear(targetYear);
      setWizardOpen(false);
      onNotify(`สร้าง/เพิ่มโครงการในปีงบประมาณ ${targetYear} สำเร็จ (${res.created_count} โครงการ)`);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const maxFyBudget = Math.max(1, ...fiscalYears.map((f) => f.total_allocated));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            จัดการปีงบประมาณ & ปรับโครงสร้างงบข้ามปี
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            รองรับทั้งการ <b className="text-slate-700">คงโครงการเดิม</b>, <b className="text-slate-700">ปรับเปลี่ยนโครงสร้าง/วงเงินใหม่</b>, ยกเลิกโครงเก่า หรือเพิ่มโครงการใหม่ในแต่ละปีงบประมาณ
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTargetYear(maxYear + 1);
            setWizardOpen(true);
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-teal-800 shadow-xs cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4" />
          สร้างปีงบใหม่ / ยกยอดปรับโครงสร้าง
        </button>
      </div>

      {/* Rollover & Restructure Wizard */}
      {wizardOpen && (
        <div className="rounded-2xl bg-white border-2 border-teal-600/40 shadow-lg overflow-hidden">
          <div className="bg-gradient-to-r from-teal-800 to-teal-700 px-6 py-4 text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-300" />
                ตัวช่วยจัดโครงสร้างงบประมาณประจำปี (คงโครงเดิม หรือ เปลี่ยนโครงก็ได้)
              </h2>
              <p className="text-xs text-teal-100 mt-0.5">
                เลือกปีงบประมาณปลายทาง แล้วเลือกแต่ละโครงการว่าจะ คงเดิม / เปลี่ยนโครง-ปรับวงเงิน / ไม่ยกยอด หรือเพิ่มโครงการใหม่
              </p>
            </div>
            <button
              type="button"
              onClick={() => setWizardOpen(false)}
              className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium hover:bg-white/25 cursor-pointer"
            >
              ปิดหน้าต่างนี้
            </button>
          </div>

          <div className="p-6 space-y-5">
            {/* Step 1: Year selection */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-xl bg-slate-50 border border-slate-200 p-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ปีงบประมาณปลายทาง (พ.ศ.)
                </label>
                <input
                  type="number"
                  value={targetYear}
                  onChange={(e) => setTargetYear(parseInt(e.target.value, 10) || maxYear + 1)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold tabular-nums focus:border-teal-600 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  รอบปี: {formatFiscalPeriod(targetYear)} (เตือน 1 เดือน: 31 ส.ค. {targetYear})
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  คัดลอกโครงสร้างอ้างอิงจากปี
                </label>
                <select
                  value={sourceYear}
                  onChange={(e) => setSourceYear(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {fiscalYears.map((fy) => (
                    <option key={fy.year_be} value={String(fy.year_be)}>
                      ปีงบประมาณ {fy.year_be} ({fy.project_count} โครงการ)
                    </option>
                  ))}
                  <option value="blank">— เริ่มโครงสร้างใหม่ทั้งหมดจากศูนย์ —</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  หมายเหตุปีงบประมาณ
                </label>
                <input
                  type="text"
                  value={yearNotes}
                  onChange={(e) => setYearNotes(e.target.value)}
                  placeholder="เช่น โครงสร้างงบ คบส. ปี 2571"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Bulk Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1 font-semibold text-emerald-800">
                  คงเดิม: {countSame}
                </span>
                <span className="rounded-lg bg-sky-50 border border-sky-200 px-2.5 py-1 font-semibold text-sky-800">
                  เปลี่ยนโครง/ปรับงบ: {countMod}
                </span>
                <span className="rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1 font-semibold text-teal-800">
                  เพิ่มใหม่: {countNew}
                </span>
                <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 font-medium text-slate-600">
                  ไม่ยกยอด: {countDrop}
                </span>
              </div>

              <button
                type="button"
                onClick={addNewRow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                เพิ่มโครงการใหม่ในรอบปี {targetYear}
              </button>
            </div>

            {/* Project Mapping Table */}
            {loadingSource ? (
              <div className="py-10 text-center text-sm text-slate-400">กำลังโหลดโครงการปีต้นทาง...</div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-xs font-semibold text-slate-600 border-b border-slate-200">
                      <th className="py-2.5 px-3 text-left whitespace-nowrap">รูปแบบการยกยอด</th>
                      <th className="py-2.5 px-3 text-left min-w-[240px]">ชื่อแผนงาน / โครงการ (แก้ไขได้ทันที)</th>
                      <th className="py-2.5 px-3 text-left min-w-[180px]">หน่วยงาน</th>
                      <th className="py-2.5 px-3 text-right w-36 whitespace-nowrap">วงเงินปี {targetYear} (บาท)</th>
                      <th className="py-2.5 px-3 text-center whitespace-nowrap">สถานะงบ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => {
                      const isDropped = r.mode === 'drop';
                      return (
                        <tr key={r.uid} className={isDropped ? 'bg-slate-50/70 opacity-50' : 'bg-white'}>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            {r.mode === 'new' ? (
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 rounded-lg bg-teal-100 px-2.5 py-1 text-xs font-semibold text-teal-800 whitespace-nowrap">
                                  <Plus className="w-3 h-3" /> โครงการใหม่
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setRows((prev) => prev.filter((x) => x.uid !== r.uid))}
                                  className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => updateRow(r.uid, { mode: 'same' })}
                                  className={`px-2 py-1 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                                    r.mode === 'same' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                                >
                                  <Copy className="w-3 h-3 shrink-0" /> คงเดิม
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateRow(r.uid, { mode: 'modified' })}
                                  className={`px-2 py-1 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                                    r.mode === 'modified' ? 'bg-sky-600 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                                >
                                  <Edit3 className="w-3 h-3 shrink-0" /> เปลี่ยนโครง
                                </button>
                                <button
                                  type="button"
                                  onClick={() => updateRow(r.uid, { mode: 'drop' })}
                                  className={`px-2 py-1 rounded-md flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                                    r.mode === 'drop' ? 'bg-rose-600 text-white shadow-xs' : 'text-slate-600'
                                  }`}
                                >
                                  <XCircle className="w-3 h-3 shrink-0" /> ไม่เอา
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              disabled={isDropped}
                              value={r.name}
                              onChange={(e) =>
                                updateRow(r.uid, {
                                  name: e.target.value,
                                  mode: r.mode === 'same' ? 'modified' : r.mode,
                                })
                              }
                              placeholder="ระบุชื่อโครงการใหม่..."
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-teal-600 focus:outline-none disabled:bg-transparent disabled:border-transparent"
                            />
                            {r.sub_count && r.sub_count > 0 && !isDropped ? (
                              <label className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-teal-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={r.copy_sub_allocations}
                                  onChange={(e) => updateRow(r.uid, { copy_sub_allocations: e.target.checked })}
                                />
                                คัดลอกวงเงินย่อย ({r.sub_count} หน่วยย่อย เช่น สสอ.) มาด้วย
                              </label>
                            ) : null}
                          </td>
                          <td className="py-2.5 px-3">
                            <input
                              type="text"
                              disabled={isDropped}
                              value={r.agency}
                              onChange={(e) =>
                                updateRow(r.uid, {
                                  agency: e.target.value,
                                  mode: r.mode === 'same' ? 'modified' : r.mode,
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                            />
                          </td>
                          <td className="py-2.5 px-3">
                            <input
                              type="number"
                              step="0.01"
                              disabled={isDropped}
                              value={r.allocated_budget}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                updateRow(r.uid, {
                                  allocated_budget: val,
                                  planned_budget: val,
                                  mode: r.mode === 'same' ? 'modified' : r.mode,
                                });
                              }}
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-right font-semibold tabular-nums focus:border-teal-600 focus:outline-none"
                            />
                            {r.original_budget !== undefined && r.allocated_budget !== r.original_budget && !isDropped && (
                              <div className="text-[10px] text-right text-sky-700 tabular-nums mt-0.5">
                                เดิม: {formatBaht(r.original_budget)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <select
                              disabled={isDropped}
                              value={r.allocation_status}
                              onChange={(e) =>
                                updateRow(r.uid, { allocation_status: e.target.value as 'allocated' | 'pending' })
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                            >
                              <option value="allocated">จัดสรรแล้ว</option>
                              <option value="pending">รอจัดสรร</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-slate-400">
                          กดปุ่ม &ldquo;เพิ่มโครงการใหม่ในรอบปี {targetYear}&rdquo; เพื่อเริ่มสร้างโครงสร้างใหม่
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Wizard Footer */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
              <div className="text-sm text-slate-700">
                สรุปปีงบประมาณ <b>{targetYear}</b>: จำนวน <b>{activeRows.length}</b> โครงการ • งบประมาณรวม{' '}
                <span className="text-lg font-bold text-teal-800 tabular-nums">{formatBaht(totalNewBudget, true)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWizardOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={submitting || activeRows.length === 0}
                  onClick={handleConfirmRollover}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {submitting ? 'กำลังสร้าง...' : `ยืนยันสร้างโครงการเข้าสู่ปี ${targetYear}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fiscal Year Cards & Multi-Year Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {fiscalYears.map((fy) => {
          const widthPct = Math.max(4, Math.round((fy.total_allocated / maxFyBudget) * 100));
          return (
            <div
              key={fy.year_be}
              className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-xl font-bold text-slate-900">ปีงบประมาณ {fy.year_be}</h3>
                      <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-medium text-teal-800">
                        {fy.project_count} โครงการ
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      ระยะเวลา: {formatFiscalPeriod(fy.year_be)} • แจ้งเตือนล่วงหน้า 1 เดือน: 31 ส.ค. {fy.year_be}
                    </p>
                  </div>
                  {(fy.alert_count > 0 || fy.overdue_count > 0) && (
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700">
                      ต้องติดตาม {fy.alert_count + fy.overdue_count} โครงการ
                    </span>
                  )}
                </div>

                {fy.notes && <p className="text-xs text-slate-500 mt-2">{fy.notes}</p>}

                {/* Comparison bar */}
                <div className="mt-4 space-y-2">
                  <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-200 relative overflow-hidden"
                      style={{ width: `${widthPct}%` }}
                    >
                      <div
                        className="h-full bg-teal-700 rounded-full"
                        style={{ width: `${Math.min(100, fy.disbursement_pct)}%` }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums pt-1">
                    <div>
                      <span className="text-slate-500 block">จัดสรรรวม</span>
                      <span className="font-bold text-slate-900">{formatBaht(fy.total_allocated)} ฿</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">เบิกจ่าย ({fy.disbursement_pct.toFixed(1)}%)</span>
                      <span className="font-bold text-sky-700">{formatBaht(fy.total_disbursed)} ฿</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 block">คงเหลือ</span>
                      <span className="font-bold text-emerald-700">{formatBaht(fy.total_remaining)} ฿</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSourceYear(String(fy.year_be));
                      setTargetYear(fy.year_be + 1);
                      setWizardOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    ยกยอด/ปรับโครงไปปี {fy.year_be + 1}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setDeleteTargetFy(fy)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer transition-colors"
                      title="ลบปีงบประมาณนี้ (ต้องยืนยัน 3 รอบ + คูลดาวน์ 3 นาที)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ลบปีงบประมาณ
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onSelectYear(fy.year_be)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                >
                  เปิดดูงบปี {fy.year_be}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 3-Round Confirmation + 3-Minute Countdown Delete Modal */}
      <DeleteFiscalYearModal
        open={Boolean(deleteTargetFy)}
        fiscalYear={deleteTargetFy}
        onClose={() => setDeleteTargetFy(null)}
        onDeleted={(deletedYearBe) => {
          setDeleteTargetFy(null);
          onChanged();
          onNotify(`ลบปีงบประมาณ พ.ศ. ${deletedYearBe} เรียบร้อยแล้ว`);
        }}
      />
    </div>
  );
}
