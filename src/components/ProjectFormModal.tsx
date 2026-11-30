import React, { useEffect, useState } from 'react';
import { Calculator, Plus, Trash2 } from 'lucide-react';
import { Modal } from './Modal';
import type { ProjectDetail } from '../types';

interface SubRow {
  id?: number;
  name: string;
  allocated_amount: string;
  notes: string;
}

interface ProjectFormModalProps {
  open: boolean;
  onClose: () => void;
  defaultFiscalYearBe: number;
  initialProject?: ProjectDetail | null;
  onSave: (payload: Record<string, unknown>, projectId?: number) => Promise<void>;
}

const AGENCY_SUGGESTIONS = [
  'สำนักงานคณะกรรมการอาหารและยา',
  'กรมสนับสนุนบริการสุขภาพ (สบส.)',
  'สำนักงานสาธารณสุขจังหวัดนนทบุรี',
  'กรมวิทยาศาสตร์การแพทย์',
  'กรมอนามัย',
];

const FUND_SUGGESTIONS = [
  'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
  'งบประมาณ สบส.',
  'งบดำเนินงาน สป.สธ.',
  'เงินบำรุง สสจ.',
];

function defaultCloseDate(yearBe: number): string {
  return `${yearBe - 543}-09-30`;
}

export function ProjectFormModal({
  open,
  onClose,
  defaultFiscalYearBe,
  initialProject,
  onSave,
}: ProjectFormModalProps) {
  const isEdit = Boolean(initialProject);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [fiscalYearBe, setFiscalYearBe] = useState(defaultFiscalYearBe);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [planGroup, setPlanGroup] = useState('');
  const [agency, setAgency] = useState(AGENCY_SUGGESTIONS[0]);
  const [fundSource, setFundSource] = useState(FUND_SUGGESTIONS[0]);
  const [deductionMode, setDeductionMode] = useState('ตัดเอง');
  const [plannedBudget, setPlannedBudget] = useState('');
  const [allocatedBudget, setAllocatedBudget] = useState('');
  const [allocationStatus, setAllocationStatus] = useState<'allocated' | 'pending'>('allocated');
  const [allocationNote, setAllocationNote] = useState('');
  const [inst1, setInst1] = useState('');
  const [inst1Doc, setInst1Doc] = useState('');
  const [inst2, setInst2] = useState('');
  const [inst2Doc, setInst2Doc] = useState('');
  const [inst3, setInst3] = useState('');
  const [inst3Doc, setInst3Doc] = useState('');
  const [closeDate, setCloseDate] = useState(defaultCloseDate(defaultFiscalYearBe));
  const [alertDays, setAlertDays] = useState('');
  const [isRecurring, setIsRecurring] = useState(true);
  const [notes, setNotes] = useState('');
  const [revisionReason, setRevisionReason] = useState('');
  const [subRows, setSubRows] = useState<SubRow[]>([]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setRevisionReason('');
    if (initialProject) {
      setFiscalYearBe(initialProject.fiscal_year_be);
      setCode(initialProject.code);
      setName(initialProject.name);
      setPlanGroup(initialProject.plan_group);
      setAgency(initialProject.agency);
      setFundSource(initialProject.fund_source);
      setDeductionMode(initialProject.deduction_mode || 'ตัดเอง');
      setPlannedBudget(String(initialProject.planned_budget));
      setAllocatedBudget(String(initialProject.allocated_budget));
      setAllocationStatus(initialProject.allocation_status);
      setAllocationNote(initialProject.allocation_note);
      setInst1(String(initialProject.installment1_amount || ''));
      setInst1Doc(initialProject.installment1_doc);
      setInst2(String(initialProject.installment2_amount || ''));
      setInst2Doc(initialProject.installment2_doc);
      setInst3(String(initialProject.installment3_amount || ''));
      setInst3Doc(initialProject.installment3_doc);
      setCloseDate(initialProject.close_date);
      setAlertDays(initialProject.alert_days_before ? String(initialProject.alert_days_before) : '');
      setIsRecurring(initialProject.is_recurring);
      setNotes(initialProject.notes);
      setSubRows(
        initialProject.sub_allocations.map((s) => ({
          id: s.id,
          name: s.name,
          allocated_amount: String(s.allocated_amount),
          notes: s.notes || '',
        }))
      );
    } else {
      setFiscalYearBe(defaultFiscalYearBe);
      setCode('');
      setName('');
      setPlanGroup(`แผนงานคบส.จังหวัดนนทบุรี ปี ${defaultFiscalYearBe}`);
      setAgency(AGENCY_SUGGESTIONS[0]);
      setFundSource(FUND_SUGGESTIONS[0]);
      setDeductionMode('ตัดเอง');
      setPlannedBudget('');
      setAllocatedBudget('');
      setAllocationStatus('allocated');
      setAllocationNote('');
      setInst1('');
      setInst1Doc('');
      setInst2('');
      setInst2Doc('');
      setInst3('');
      setInst3Doc('');
      setCloseDate(defaultCloseDate(defaultFiscalYearBe));
      setAlertDays('');
      setIsRecurring(true);
      setNotes('');
      setSubRows([]);
    }
  }, [open, initialProject, defaultFiscalYearBe]);

  const sumInstallments = () => {
    const total = (parseFloat(inst1) || 0) + (parseFloat(inst2) || 0) + (parseFloat(inst3) || 0);
    setAllocatedBudget(String(Math.round(total * 100) / 100));
    if (!plannedBudget) setPlannedBudget(String(Math.round(total * 100) / 100));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('กรุณาระบุชื่อแผนงาน/โครงการ');
      return;
    }
    const allocNum = parseFloat(allocatedBudget) || 0;
    const plannedNum = parseFloat(plannedBudget) || allocNum;
    setSaving(true);
    setError('');
    try {
      await onSave(
        {
          fiscal_year_be: fiscalYearBe,
          code,
          name: name.trim(),
          plan_group: planGroup.trim(),
          agency: agency.trim() || AGENCY_SUGGESTIONS[0],
          fund_source: fundSource.trim() || FUND_SUGGESTIONS[0],
          deduction_mode: deductionMode,
          planned_budget: plannedNum,
          allocated_budget: allocNum,
          allocation_status: allocationStatus,
          allocation_note: allocationNote.trim(),
          installment1_amount: inst1 !== '' ? parseFloat(inst1) || 0 : allocationStatus === 'pending' ? 0 : allocNum,
          installment1_doc: inst1Doc.trim(),
          installment2_amount: parseFloat(inst2) || 0,
          installment2_doc: inst2Doc.trim(),
          installment3_amount: parseFloat(inst3) || 0,
          installment3_doc: inst3Doc.trim(),
          close_date: closeDate,
          alert_days_before: alertDays ? parseInt(alertDays, 10) : null,
          is_recurring: isRecurring,
          notes: notes.trim(),
          revision_reason: revisionReason.trim(),
          sub_allocations: subRows
            .filter((s) => s.name.trim())
            .map((s) => ({
              ...(s.id ? { id: s.id } : {}),
              name: s.name.trim(),
              allocated_amount: parseFloat(s.allocated_amount) || 0,
              notes: s.notes.trim(),
            })),
        },
        initialProject?.id
      );
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'แก้ไขโครงสร้าง / วงเงินโครงการ' : 'เพิ่มโครงการ / บัญชีคุมยอดใหม่'}
      subtitle="สามารถกำหนดงวดจัดสรร วงเงินย่อยรายอำเภอ/สสอ. และวันปิดโครงการได้อย่างยืดหยุ่น"
      maxWidth="4xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* Section 1: Basic Info */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">ปีงบประมาณ (พ.ศ.)</label>
            <input
              type="number"
              value={fiscalYearBe}
              disabled={isEdit}
              onChange={(e) => {
                const yr = parseInt(e.target.value, 10) || defaultFiscalYearBe;
                setFiscalYearBe(yr);
                setCloseDate(defaultCloseDate(yr));
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none disabled:bg-slate-100"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">รหัสโครงการ / รหัสบัญชี</label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="เช่น FDA-70-03"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">วิธีตัดงบประมาณ</label>
            <select
              value={deductionMode}
              onChange={(e) => setDeductionMode(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none bg-white"
            >
              <option value="ตัดเอง">ตัดเอง</option>
              <option value="ตัดที่แผน">งบประมาณ (ตัดที่แผน)</option>
              <option value="ค่อยๆ ตัดงบไป">ค่อยๆ ตัดงบไป</option>
            </select>
          </div>

          <div className="md:col-span-12">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              ชื่อแผนงาน / โครงการ <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="เช่น โครงการพัฒนาสถานที่จำหน่ายเครื่องดื่มสู่มาตรฐาน น้ำแข็ง OK จังหวัดนนทบุรี"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">หน่วยงานเจ้าของงบ</label>
            <input
              type="text"
              list="agency-list"
              value={agency}
              onChange={(e) => setAgency(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
            <datalist id="agency-list">
              {AGENCY_SUGGESTIONS.map((a) => (
                <option key={a} value={a} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">แหล่งงบ / หมวดรายจ่าย</label>
            <input
              type="text"
              list="fund-list"
              value={fundSource}
              onChange={(e) => setFundSource(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
            <datalist id="fund-list">
              {FUND_SUGGESTIONS.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </div>

          <div className="md:col-span-12">
            <label className="block text-xs font-medium text-slate-600 mb-1">กลุ่มแผนงานย่อย (ถ้ามี)</label>
            <input
              type="text"
              value={planGroup}
              onChange={(e) => setPlanGroup(e.target.value)}
              placeholder="เช่น แผนงานคบส.จังหวัดนนทบุรี ปี 2570"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Section 2: Budget & Installments */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-800">วงเงินงบประมาณและการจัดสรรรายงวด</h3>
            <button
              type="button"
              onClick={sumInstallments}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-xs font-medium text-teal-700 hover:bg-teal-50 cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              รวมงวด 1–3 เป็นงบจัดสรร
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                งบประมาณที่ได้รับจัดสรร / ยอดโครงการ (บาท) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={allocatedBudget}
                onChange={(e) => setAllocatedBudget(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">ยอดในแผน (บาท — กรณีต่างจากยอดโครงการ)</label>
              <input
                type="number"
                step="0.01"
                value={plannedBudget}
                onChange={(e) => setPlannedBudget(e.target.value)}
                placeholder="เว้นว่าง = เท่ากับยอดจัดสรร"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">สถานะการจัดสรร</label>
              <select
                value={allocationStatus}
                onChange={(e) => setAllocationStatus(e.target.value as 'allocated' | 'pending')}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="allocated">ได้รับจัดสรรแล้ว (OK)</option>
                <option value="pending">รอจัดสรรจริง (ยังไม่ได้รับเงิน)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="flex gap-2">
              <div className="w-36 shrink-0">
                <label className="block text-xs text-slate-500 mb-1">งวดที่ 1 (บาท)</label>
                <input
                  type="number"
                  step="0.01"
                  value={inst1}
                  onChange={(e) => setInst1(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-slate-500 mb-1">ตามหนังสือที่ (งวด 1)</label>
                <input
                  type="text"
                  value={inst1Doc}
                  onChange={(e) => setInst1Doc(e.target.value)}
                  placeholder="เลขที่หนังสือจัดสรรงวด 1"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <div className="w-36 shrink-0">
                <label className="block text-xs text-slate-500 mb-1">งวดที่ 2 (บาท)</label>
                <input
                  type="number"
                  step="0.01"
                  value={inst2}
                  onChange={(e) => setInst2(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-slate-500 mb-1">ตามหนังสือที่ (งวด 2)</label>
                <input
                  type="text"
                  value={inst2Doc}
                  onChange={(e) => setInst2Doc(e.target.value)}
                  placeholder="เลขที่หนังสือจัดสรรงวด 2"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="flex gap-2">
              <div className="w-36 shrink-0">
                <label className="block text-xs text-slate-500 mb-1">งวดที่ 3 (บาท)</label>
                <input
                  type="number"
                  step="0.01"
                  value={inst3}
                  onChange={(e) => setInst3(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-slate-500 mb-1">ตามหนังสือที่ (งวด 3)</label>
                <input
                  type="text"
                  value={inst3Doc}
                  onChange={(e) => setInst3Doc(e.target.value)}
                  placeholder="เลขที่หนังสือจัดสรรงวด 3"
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">หมายเหตุการจัดสรรงบ</label>
              <input
                type="text"
                value={allocationNote}
                onChange={(e) => setAllocationNote(e.target.value)}
                placeholder="เช่น รอจัดสรรจริง ยังไม่ได้เงิน ณ ... หรือ ยอดโครงการ vs ยอดแผน"
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Closing & Alert Rules */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              วันปิดโครงการ (ค่าเริ่มต้น 30 ก.ย.)
            </label>
            <input
              type="date"
              required
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              เตือนก่อนปิดล่วงหน้า (วัน)
            </label>
            <input
              type="number"
              min={1}
              max={180}
              value={alertDays}
              onChange={(e) => setAlertDays(e.target.value)}
              placeholder="ค่าเริ่มต้นระบบ (30 วัน / 1 เดือน)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="flex items-end pb-1.5">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              โครงการต่อเนื่อง (ยกยอดไปปีถัดไปได้)
            </label>
          </div>
        </div>

        {/* Section 4: Optional Sub-Allocations */}
        <div className="rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-800">
                วงเงินย่อยระดับหน่วยงาน / อำเภอ (ไม่บังคับ)
              </h3>
              <p className="text-xs text-slate-500">
                ใช้กรณีมีการแบ่งวงเงินให้หน่วยย่อย เช่น สสอ.บางใหญ่, สสอ.ปากเกร็ด เพื่อคุมยอดคงเหลือแยกแต่ละหน่วย
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSubRows([...subRows, { name: '', allocated_amount: '', notes: '' }])}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มหน่วยย่อย
            </button>
          </div>

          {subRows.length > 0 && (
            <div className="space-y-2">
              {subRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) => {
                      const next = [...subRows];
                      next[idx].name = e.target.value;
                      setSubRows(next);
                    }}
                    placeholder="ชื่อหน่วยย่อย เช่น สสอ.บางใหญ่"
                    className="col-span-5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={row.allocated_amount}
                    onChange={(e) => {
                      const next = [...subRows];
                      next[idx].allocated_amount = e.target.value;
                      setSubRows(next);
                    }}
                    placeholder="วงเงิน (บาท)"
                    className="col-span-3 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm tabular-nums"
                  />
                  <input
                    type="text"
                    value={row.notes}
                    onChange={(e) => {
                      const next = [...subRows];
                      next[idx].notes = e.target.value;
                      setSubRows(next);
                    }}
                    placeholder="หมายเหตุ"
                    className="col-span-3 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setSubRows(subRows.filter((_, i) => i !== idx))}
                    className="col-span-1 flex justify-center p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">หมายเหตุทั่วไป</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="เช่น ค่อยๆ ตัดงบไป"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          {isEdit && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                เหตุผลการปรับโครงสร้าง/วงเงิน (บันทึกในประวัติ)
              </label>
              <input
                type="text"
                value={revisionReason}
                onChange={(e) => setRevisionReason(e.target.value)}
                placeholder="เช่น ได้รับจัดสรรงวดที่ 2 เพิ่มเติม / ปรับแผนกิจกรรม"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'กำลังบันทึก...' : isEdit ? 'บันทึกการปรับโครงสร้าง' : 'สร้างโครงการ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
