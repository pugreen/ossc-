import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  History,
  Layers,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Banknote,
} from 'lucide-react';
import { api } from '../api';
import type { ProjectDetail, Transaction } from '../types';
import { formatBaht, formatFiscalPeriod, formatThaiDate, getAlertStyle } from '../utils/format';
import { ProjectFormModal } from '../components/ProjectFormModal';
import { TransactionModal } from '../components/TransactionModal';

interface ProjectDetailPageProps {
  projectId: number;
  onBack: () => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}

export function ProjectDetailPage({ projectId, onBack, onChanged, onNotify }: ProjectDetailPageProps) {
  const [project, setProject] = useState<ProjectDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'ledger' | 'revisions'>('ledger');
  const [subFilter, setSubFilter] = useState<number | 'all'>('all');

  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [quickDisburseMode, setQuickDisburseMode] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getProjectDetail(projectId);
      setProject(res.project);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [projectId]);

  if (loading || !project) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center text-slate-500">
        กำลังโหลดบัญชีคุมยอดงบประมาณ...
      </div>
    );
  }

  const alertSt = getAlertStyle(project.alert.level);
  const hasSubs = project.sub_allocations.length > 0;
  const visibleTx =
    subFilter === 'all'
      ? project.transactions
      : project.transactions.filter((t) => t.sub_allocation_id === subFilter);

  const handleSaveProject = async (payload: Record<string, unknown>, id?: number) => {
    if (!id) return;
    const res = await api.updateProject(id, payload);
    setProject(res.project);
    onChanged();
    onNotify('บันทึกการปรับโครงสร้างโครงการเรียบร้อยแล้ว');
  };

  const handleSaveTx = async (payload: Record<string, unknown>, txId?: number) => {
    const res = txId
      ? await api.updateTransaction(txId, payload)
      : await api.createTransaction(project.id, payload);
    setProject(res.project);
    onChanged();
    onNotify(txId ? 'อัปเดตรายการตัดงบเรียบร้อยแล้ว' : 'บันทึกรายการตัดงบใหม่เรียบร้อยแล้ว');
  };

  const handleDeleteTx = async (tx: Transaction) => {
    const amountText = tx.is_unknown_amount
      ? 'ยังไม่ทราบวงเงิน'
      : formatBaht(tx.disbursed_amount || tx.committed_amount, true);
    if (!window.confirm(`ยืนยันลบรายการ "${tx.description}" (${amountText})?`)) {
      return;
    }
    const res = await api.deleteTransaction(tx.id);
    setProject(res.project);
    onChanged();
    onNotify('ลบรายการตัดงบแล้ว');
  };

  const handleToggleClose = async () => {
    if (project.project_status === 'closed') {
      const res = await api.reopenProject(project.id);
      setProject(res.project);
      onChanged();
      onNotify('เปิดโครงการกลับมาดำเนินการอีกครั้งแล้ว');
    } else {
      const note = window.prompt(
        `ยืนยันปิดโครงการ "${project.name}"?\nงบคงเหลือปัจจุบัน: ${formatBaht(project.remaining_budget, true)}\nระบุหมายเหตุการปิดโครงการ (ถ้ามี):`,
        ''
      );
      if (note === null) return;
      const res = await api.closeProject(project.id, note);
      setProject(res.project);
      onChanged();
      onNotify('ปิดโครงการเรียบร้อยแล้ว');
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm(`ยืนยันลบโครงการ "${project.name}" และรายการตัดงบทั้งหมด? การลบไม่สามารถย้อนกลับได้`)) {
      return;
    }
    await api.deleteProject(project.id);
    onChanged();
    onNotify('ลบโครงการเรียบร้อยแล้ว');
    onBack();
  };

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับหน้ารายการโครงการ
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ใบคุมยอด
          </button>
          <a
            href={`/api/excel/export/project/${project.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            ส่งออก Excel
          </a>
          <button
            type="button"
            onClick={() => setEditProjectOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            แก้โครงสร้าง/วงเงิน
          </button>
          <button
            type="button"
            onClick={handleToggleClose}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium cursor-pointer ${
              project.project_status === 'closed'
                ? 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                : 'bg-slate-800 text-white hover:bg-slate-900'
            }`}
          >
            {project.project_status === 'closed' ? (
              <>
                <RotateCcw className="w-4 h-4" /> เปิดโครงการใหม่
              </>
            ) : (
              <>
                <Lock className="w-4 h-4" /> ปิดโครงการ
              </>
            )}
          </button>
          <button
            type="button"
            disabled={project.project_status === 'closed'}
            onClick={() => {
              setEditingTx(null);
              setQuickDisburseMode(false);
              setTxModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer shadow-xs"
          >
            <Plus className="w-4 h-4" />
            ตัดงบ / เพิ่มรายการ
          </button>
        </div>
      </div>

      {/* Official Header Sheet Card (mirrors Excel top block!) */}
      <div className="print-card rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-gradient-to-r from-[#0D4F47] to-[#146C61] px-6 py-4 text-white flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-teal-100 uppercase tracking-wide">
              บัญชีคุมยอดงบประมาณ ปี {project.fiscal_year_be} ({formatFiscalPeriod(project.fiscal_year_be)})
            </div>
            <h1 className="text-xl font-bold mt-1 leading-snug">{project.name}</h1>
          </div>
          <div
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold shrink-0 ${alertSt.bg} ${alertSt.text} ${alertSt.border}`}
          >
            <CalendarClock className="w-4 h-4 shrink-0" />
            <div>
              <div>{project.alert.message}</div>
              <div className="font-normal opacity-80">
                ปิดโครงการ: {formatThaiDate(project.close_date)} (เริ่มเตือน {formatThaiDate(project.alert.alert_start_date)})
              </div>
            </div>
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 border-b border-slate-100">
          <div className="lg:col-span-7 space-y-2 text-sm">
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-500">หน่วยงาน:</span>
              <span className="col-span-8 font-medium text-slate-900">{project.agency}</span>
            </div>
            {project.plan_group && (
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-4 text-slate-500">กลุ่มแผนงาน:</span>
                <span className="col-span-8 text-slate-800">{project.plan_group}</span>
              </div>
            )}
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-500">แหล่งงบ / หมวดรายจ่าย:</span>
              <span className="col-span-8 text-slate-800">{project.fund_source}</span>
            </div>
            <div className="grid grid-cols-12 gap-2">
              <span className="col-span-4 text-slate-500">รูปแบบตัดงบ / สถานะ:</span>
              <span className="col-span-8 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                  {project.deduction_mode}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                    project.allocation_status === 'allocated'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-violet-100 text-violet-800'
                  }`}
                >
                  {project.allocation_status === 'allocated' ? 'ได้รับจัดสรรแล้ว (OK)' : 'รอจัดสรรจริง (ยังไม่ได้รับเงิน)'}
                </span>
              </span>
            </div>
            {(project.allocation_note || project.notes) && (
              <div className="grid grid-cols-12 gap-2">
                <span className="col-span-4 text-slate-500">หมายเหตุ:</span>
                <span className="col-span-8 text-amber-800 text-xs font-medium">
                  {[project.allocation_note, project.notes].filter(Boolean).join(' • ')}
                </span>
              </div>
            )}
          </div>

          {/* Installments Table */}
          <div className="lg:col-span-5 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between font-semibold text-slate-700 pb-1 border-b border-slate-200">
              <span>รายละเอียดการจัดสรรงบรายงวด</span>
              {project.planned_budget !== project.allocated_budget && (
                <span className="text-slate-500 font-normal tabular-nums">
                  ยอดในแผน: {formatBaht(project.planned_budget)} ฿
                </span>
              )}
            </div>
            {[
              { label: 'งวดที่ 1', amt: project.installment1_amount, doc: project.installment1_doc },
              { label: 'งวดที่ 2', amt: project.installment2_amount, doc: project.installment2_doc },
              { label: 'งวดที่ 3', amt: project.installment3_amount, doc: project.installment3_doc },
            ].map((ins) => (
              <div key={ins.label} className="flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">{ins.label}</span>
                <span className="text-slate-500 truncate flex-1 text-right">
                  {ins.doc ? `หนังสือ: ${ins.doc}` : '—'}
                </span>
                <span className="font-semibold text-slate-900 tabular-nums w-28 text-right">
                  {ins.amt > 0 ? `${formatBaht(ins.amt)} ฿` : '—'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 4 Financial Summary Boxes */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-100">
          <div className="p-4">
            <div className="text-xs text-slate-500">งบประมาณที่ได้รับจัดสรร</div>
            <div className="text-xl font-bold text-slate-900 tabular-nums mt-1">
              {formatBaht(project.allocated_budget)} <span className="text-xs font-normal text-slate-500">บาท</span>
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">เบิกจ่ายจริงสะสม ({project.disbursement_pct.toFixed(1)}%)</div>
            <div className="text-xl font-bold text-sky-700 tabular-nums mt-1">
              {formatBaht(project.total_disbursed)} <span className="text-xs font-normal text-slate-500">บาท</span>
            </div>
          </div>
          <div className="p-4">
            <div className="text-xs text-slate-500">ก่อหนี้ผูกพัน / รอเบิกจ่าย</div>
            <div className="text-xl font-bold text-amber-700 tabular-nums mt-1">
              {formatBaht(project.total_unpaid_committed)} <span className="text-xs font-normal text-slate-500">บาท</span>
            </div>
          </div>
          <div className="p-4 bg-emerald-50/50">
            <div className="text-xs text-emerald-800 font-medium">งบประมาณคงเหลือ</div>
            <div
              className={`text-xl font-bold tabular-nums mt-1 ${
                project.remaining_budget < 0 ? 'text-rose-700' : 'text-emerald-800'
              }`}
            >
              {formatBaht(project.remaining_budget)} <span className="text-xs font-normal text-slate-500">บาท</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Allocations Panel (if project has district/sub-unit allocations like Sheet 6) */}
      {hasSubs && (
        <div className="print-card rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-teal-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                คุมยอดวงเงินย่อยรายหน่วยงาน / อำเภอ
              </h2>
            </div>
            <div className="no-print flex items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSubFilter('all')}
                className={`rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                  subFilter === 'all' ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                ทั้งหมด
              </button>
              {project.sub_allocations.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSubFilter(s.id)}
                  className={`rounded-lg px-2.5 py-1 font-medium cursor-pointer ${
                    subFilter === s.id ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {s.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {project.sub_allocations.map((s) => {
              const spent = s.disbursed_total ?? 0;
              const rem = s.remaining ?? s.allocated_amount;
              const pct = s.allocated_amount > 0 ? Math.min(100, (spent / s.allocated_amount) * 100) : 0;
              return (
                <div
                  key={s.id}
                  onClick={() => setSubFilter(subFilter === s.id ? 'all' : s.id)}
                  className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                    subFilter === s.id
                      ? 'border-teal-500 bg-teal-50/40 ring-1 ring-teal-500'
                      : 'border-slate-200 bg-slate-50/60 hover:border-teal-300'
                  }`}
                >
                  <div className="flex justify-between items-center text-sm font-semibold text-slate-900">
                    <span>{s.name}</span>
                    <span className="text-xs text-teal-700 tabular-nums">{pct.toFixed(1)}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 mt-2 overflow-hidden">
                    <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="grid grid-cols-3 gap-1 mt-2.5 text-[11px] tabular-nums">
                    <div>
                      <span className="text-slate-500 block">ยอดรวม</span>
                      <span className="font-semibold text-slate-800">{formatBaht(s.allocated_amount)}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">ใช้จ่าย</span>
                      <span className="font-semibold text-sky-700">{formatBaht(spent)}</span>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500 block">เหลือ</span>
                      <span className={`font-bold ${rem < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {formatBaht(rem)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabs (Ledger vs Revision Log) */}
      <div className="no-print flex items-center justify-between border-b border-slate-200">
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'ledger'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            ตารางบัญชีคุมยอด ({visibleTx.length} รายการ)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('revisions')}
            className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'revisions'
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <History className="w-4 h-4" />
            ประวัติการปรับโครงสร้าง / วงเงิน ({project.revision_logs.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleDeleteProject}
          className="text-xs text-slate-400 hover:text-rose-600 inline-flex items-center gap-1 py-2 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          ลบโครงการนี้
        </button>
      </div>

      {/* Main Ledger Table (2-tier Excel-style grouped header!) */}
      {activeTab === 'ledger' ? (
        <div className="space-y-4">
          <div className="print-card rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  {/* Tier 1 Group Header */}
                  <tr className="text-xs font-bold border-b border-slate-200">
                    <th
                      colSpan={hasSubs ? 5 : 4}
                      className="bg-amber-50/80 text-amber-900 py-2 px-3 text-center border-r border-slate-200"
                    >
                      ก่อหนี้ผูกพัน / ยืมเงิน
                    </th>
                    <th
                      colSpan={hasSubs ? 7 : 6}
                      className="bg-teal-50/80 text-teal-900 py-2 px-3 text-center"
                    >
                      เบิกจ่ายและยอดคงเหลือสะสม
                    </th>
                  </tr>
                  {/* Tier 2 Column Header */}
                  <tr className="bg-slate-50 text-[11px] font-semibold text-slate-700 border-b border-slate-200">
                    <th className="py-2.5 px-2 text-center w-10">ที่</th>
                    <th className="py-2.5 px-2 text-left">หนังสือขออนุมัติ</th>
                    <th className="py-2.5 px-2 text-left min-w-[155px]">รายการ</th>
                    {hasSubs && <th className="py-2.5 px-2 text-left">หน่วยย่อย</th>}
                    <th className="py-2.5 px-2 text-right border-r border-slate-200 whitespace-nowrap">จำนวนเงิน</th>
                    <th className="py-2.5 px-2 text-left min-w-[130px]">เลขที่หนังสือ</th>
                    <th className="py-2.5 px-2 text-center whitespace-nowrap">เดือน/ปี</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">เบิกจ่าย</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">รวมใช้จ่าย</th>
                    <th className="py-2.5 px-2 text-right whitespace-nowrap">คงเหลือ</th>
                    {hasSubs && <th className="py-2.5 px-2 text-right whitespace-nowrap">เหลือ(ย่อย)</th>}
                    <th className="no-print py-2.5 px-2 text-center w-20">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs sm:text-[13px]">
                  {visibleTx.map((tx) => (
                    <tr
                      key={tx.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        tx.status === 'committed'
                          ? 'bg-amber-50/25'
                          : tx.status === 'planned'
                            ? 'bg-slate-50/40 text-slate-600'
                            : ''
                      }`}
                    >
                      <td className="py-2.5 px-2 text-center text-slate-500 tabular-nums">{tx.seq_no}</td>
                      <td className="py-2.5 px-2 text-xs text-slate-600">{tx.approval_doc || '—'}</td>
                      <td className="py-2.5 px-2">
                        <div className="font-medium text-slate-900">{tx.description}</div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          {tx.status === 'committed' && (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                              ก่อหนี้/รอเบิกจ่าย
                            </span>
                          )}
                          {tx.status === 'committed' && tx.commitment_date && (
                            <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-medium text-amber-900">
                              ก่อหนี้ {formatThaiDate(tx.commitment_date)}
                            </span>
                          )}
                          {tx.status === 'planned' && (
                            <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-700">
                              ประมาณการ
                            </span>
                          )}
                          {tx.notes && <span className="text-[11px] text-slate-500">{tx.notes}</span>}
                        </div>
                      </td>
                      {hasSubs && (
                        <td className="py-2.5 px-2 text-xs">
                          {tx.sub_allocation_name ? (
                            <span className="rounded-md bg-teal-50 px-1.5 py-0.5 font-medium text-teal-800 whitespace-nowrap">
                              {tx.sub_allocation_name}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
                      <td className="py-2.5 px-2 text-right tabular-nums text-slate-800 border-r border-slate-100 whitespace-nowrap">
                        {tx.is_unknown_amount ? (
                          <span className="inline-flex items-center rounded-md bg-violet-100 border border-violet-200 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
                            ยังไม่ทราบวงเงิน
                          </span>
                        ) : tx.committed_amount > 0 ? (
                          formatBaht(tx.committed_amount)
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-xs text-slate-700">{tx.disbursement_doc || '—'}</td>
                      <td className="py-2.5 px-2 text-center text-xs text-slate-600 whitespace-nowrap">
                        {tx.month_label || (tx.tx_date ? formatThaiDate(tx.tx_date) : '—')}
                      </td>
                      <td className="py-2.5 px-2 text-right font-semibold text-sky-700 tabular-nums whitespace-nowrap">
                        {tx.disbursed_amount > 0 ? formatBaht(tx.disbursed_amount) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                        {formatBaht(tx.running_disbursed)}
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-semibold tabular-nums whitespace-nowrap ${
                          (tx.running_remaining ?? 0) < 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatBaht(tx.running_remaining)}
                      </td>
                      {hasSubs && (
                        <td className="py-2.5 px-2 text-right text-xs font-medium text-teal-800 tabular-nums whitespace-nowrap">
                          {tx.sub_running_remaining != null ? formatBaht(tx.sub_running_remaining) : '—'}
                        </td>
                      )}
                      <td className="no-print py-2.5 px-2">
                        <div className="flex items-center justify-center gap-1">
                          {tx.status !== 'disbursed' && project.project_status !== 'closed' && (
                            <button
                              type="button"
                              title="บันทึกเบิกจ่ายจริง"
                              onClick={() => {
                                setEditingTx(tx);
                                setQuickDisburseMode(true);
                                setTxModalOpen(true);
                              }}
                              className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="แก้ไขรายการ"
                            onClick={() => {
                              setEditingTx(tx);
                              setQuickDisburseMode(false);
                              setTxModalOpen(true);
                            }}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            title="ลบรายการ"
                            onClick={() => handleDeleteTx(tx)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}

                  {visibleTx.length === 0 && (
                    <tr>
                      <td colSpan={hasSubs ? 12 : 10} className="py-12 text-center text-slate-400">
                        ยังไม่มีรายการก่อหนี้หรือเบิกจ่ายในบัญชีนี้ — กดปุ่ม &ldquo;ตัดงบ / เพิ่มรายการ&rdquo; เพื่อเริ่มบันทึก
                      </td>
                    </tr>
                  )}
                </tbody>
                {visibleTx.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-50 font-bold text-slate-900 border-t-2 border-slate-200 tabular-nums">
                      <td colSpan={hasSubs ? 4 : 3} className="py-3 px-4 text-right text-xs">
                        รวมยอดทั้งหมด ({project.transactions.length} รายการ)
                      </td>
                      <td className="py-3 px-3 text-right border-r border-slate-200">
                        {formatBaht(project.total_committed)}
                      </td>
                      <td colSpan={2} className="py-3 px-3 text-right text-xs text-slate-500">
                        รวมเบิกจ่าย / คงเหลือสุทธิ
                      </td>
                      <td className="py-3 px-3 text-right text-sky-800">{formatBaht(project.total_disbursed)}</td>
                      <td className="py-3 px-3 text-right">{formatBaht(project.total_disbursed)}</td>
                      <td className="py-3 px-3 text-right text-emerald-800">
                        {formatBaht(project.remaining_budget)}
                      </td>
                      {hasSubs && <td />}
                      <td className="no-print" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* Monthly Disbursement Strip (like right-side monthly tally in Excel!) */}
          {project.monthly_summary.length > 0 && (
            <div className="print-card rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <h3 className="text-xs font-semibold text-slate-600 mb-2.5">สรุปยอดเบิกจ่ายแยกตามเดือน</h3>
              <div className="flex flex-wrap gap-2">
                {project.monthly_summary.map((ms) => (
                  <div
                    key={ms.month_key}
                    className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs"
                  >
                    <span className="text-slate-500">{ms.month_label}</span>
                    <span className="mx-1.5 text-slate-300">|</span>
                    <span className="font-bold text-teal-800 tabular-nums">{formatBaht(ms.amount)} ฿</span>
                    <span className="text-slate-400 ml-1">({ms.count})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Revision History Tab */
        <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">ประวัติการปรับโครงสร้างและการเปลี่ยนแปลงวงเงิน</h3>
          <div className="space-y-2.5">
            {project.revision_logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-4 py-3 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <p className="text-xs text-slate-600 mt-0.5">{log.detail}</p>
                  </div>
                </div>
                <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                  {formatThaiDate(log.created_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      <ProjectFormModal
        open={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        defaultFiscalYearBe={project.fiscal_year_be}
        initialProject={project}
        onSave={handleSaveProject}
      />

      <TransactionModal
        open={txModalOpen}
        onClose={() => setTxModalOpen(false)}
        project={project}
        initialTx={editingTx}
        quickDisburseMode={quickDisburseMode}
        onSave={handleSaveTx}
      />
    </div>
  );
}
