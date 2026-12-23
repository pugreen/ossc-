import React, { useEffect, useState } from 'react';
import { AlertCircle, CalendarClock, HelpCircle } from 'lucide-react';
import { Modal } from './Modal';
import type { ProjectDetail, Transaction, TransactionStatus } from '../types';
import { formatBaht, formatThaiDate } from '../utils/format';

interface TransactionModalProps {
  open: boolean;
  onClose: () => void;
  project: ProjectDetail;
  initialTx?: Transaction | null;
  quickDisburseMode?: boolean;
  onSave: (payload: Record<string, unknown>, txId?: number) => Promise<void>;
}

function addDaysIso(iso: string, days: number): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function todayLocalIso(): string {
  const now = new Date();
  const th = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return th.toISOString().slice(0, 10);
}

export function TransactionModal({
  open,
  onClose,
  project,
  initialTx,
  quickDisburseMode = false,
  onSave,
}: TransactionModalProps) {
  const isEdit = Boolean(initialTx);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [status, setStatus] = useState<TransactionStatus>('disbursed');
  const [subAllocationId, setSubAllocationId] = useState<string>('');
  const [approvalDoc, setApprovalDoc] = useState('');
  const [description, setDescription] = useState('');
  const [committedAmount, setCommittedAmount] = useState('');
  const [isUnknownAmount, setIsUnknownAmount] = useState(false);
  const [commitmentDate, setCommitmentDate] = useState('');
  const [disbursementDoc, setDisbursementDoc] = useState('');
  const [txDate, setTxDate] = useState('');
  const [monthLabel, setMonthLabel] = useState('');
  const [disbursedAmount, setDisbursedAmount] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const today = todayLocalIso();
    if (initialTx) {
      const targetStatus: TransactionStatus = quickDisburseMode ? 'disbursed' : initialTx.status;
      setStatus(targetStatus);
      setSubAllocationId(initialTx.sub_allocation_id ? String(initialTx.sub_allocation_id) : '');
      setApprovalDoc(initialTx.approval_doc);
      setDescription(initialTx.description);
      const wasUnknown = Boolean(initialTx.is_unknown_amount);
      setIsUnknownAmount(quickDisburseMode ? false : wasUnknown);
      setCommittedAmount(wasUnknown && !quickDisburseMode ? '' : initialTx.committed_amount > 0 ? String(initialTx.committed_amount) : '');
      setCommitmentDate(initialTx.commitment_date || initialTx.tx_date || today);
      setDisbursementDoc(initialTx.disbursement_doc);
      setTxDate(quickDisburseMode ? today : initialTx.tx_date || today);
      setMonthLabel(quickDisburseMode ? '' : initialTx.month_label);
      setDisbursedAmount(
        quickDisburseMode
          ? wasUnknown
            ? ''
            : String(initialTx.committed_amount || initialTx.disbursed_amount || '')
          : String(initialTx.disbursed_amount)
      );
      setNotes(initialTx.notes);
    } else {
      setStatus('disbursed');
      setSubAllocationId('');
      setApprovalDoc('');
      setDescription('');
      setCommittedAmount('');
      setIsUnknownAmount(false);
      setCommitmentDate(today);
      setDisbursementDoc('');
      setTxDate(today);
      setMonthLabel('');
      setDisbursedAmount('');
      setNotes('');
    }
  }, [open, initialTx, quickDisburseMode]);

  const enteredDisbursed = status === 'disbursed' && !isUnknownAmount ? parseFloat(disbursedAmount) || 0 : 0;
  const previousDisbursed = initialTx ? initialTx.disbursed_amount : 0;
  const projectedRemaining = Math.round((project.remaining_budget + previousDisbursed - enteredDisbursed) * 100) / 100;
  const isOverBudget = projectedRemaining < 0;

  const selectedSub = project.sub_allocations.find((s) => String(s.id) === subAllocationId);
  const subPrevDisbursed =
    initialTx && String(initialTx.sub_allocation_id || '') === subAllocationId ? initialTx.disbursed_amount : 0;
  const subProjectedRemaining = selectedSub
    ? Math.round(((selectedSub.remaining ?? selectedSub.allocated_amount) + subPrevDisbursed - enteredDisbursed) * 100) / 100
    : null;

  const dueDate30 = status === 'committed' && commitmentDate ? addDaysIso(commitmentDate, 30) : '';

  const handleStatusChange = (next: TransactionStatus) => {
    setStatus(next);
    if (next === 'disbursed') {
      setIsUnknownAmount(false);
      if (!disbursedAmount && committedAmount) setDisbursedAmount(committedAmount);
    } else {
      setDisbursedAmount('0');
      if (next === 'committed' && !commitmentDate) {
        setCommitmentDate(todayLocalIso());
      }
    }
  };

  const handleToggleUnknownAmount = (checked: boolean) => {
    setIsUnknownAmount(checked);
    if (checked) {
      if (status === 'disbursed') {
        setStatus('committed');
        if (!commitmentDate) setCommitmentDate(todayLocalIso());
      }
      setCommittedAmount('');
      setDisbursedAmount('0');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setError('กรุณาระบุชื่อรายการ');
      return;
    }
    if (status === 'disbursed' && (!disbursedAmount || parseFloat(disbursedAmount) < 0)) {
      setError('กรุณาระบุจำนวนเงินเบิกจ่ายจริง');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const unknownFlag = isUnknownAmount && status !== 'disbursed';
      const committed = unknownFlag ? 0 : parseFloat(committedAmount) || parseFloat(disbursedAmount) || 0;
      const disbursed = unknownFlag ? 0 : status === 'disbursed' ? parseFloat(disbursedAmount) || 0 : 0;
      await onSave(
        {
          sub_allocation_id: subAllocationId ? parseInt(subAllocationId, 10) : null,
          approval_doc: approvalDoc.trim(),
          description: description.trim(),
          committed_amount: committed,
          is_unknown_amount: unknownFlag,
          commitment_date: status === 'committed' ? commitmentDate || todayLocalIso() : commitmentDate,
          disbursement_doc: disbursementDoc.trim(),
          tx_date: txDate,
          month_label: monthLabel.trim(),
          disbursed_amount: disbursed,
          status,
          notes: notes.trim(),
        },
        initialTx?.id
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
      title={
        quickDisburseMode
          ? 'บันทึกการเบิกจ่ายจริง (ตัดงบจากรายการก่อหนี้)'
          : isEdit
            ? 'แก้ไขรายการตัดงบประมาณ'
            : 'เพิ่มรายการตัดงบ / ก่อหนี้ผูกพัน'
      }
      subtitle={project.name}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {quickDisburseMode && initialTx?.is_unknown_amount && (
          <div className="rounded-xl bg-violet-50 border border-violet-200 px-4 py-3 text-xs text-violet-900 flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-violet-700 shrink-0" />
            <span>
              รายการนี้เดิมบันทึกไว้เป็น <b>&ldquo;ยังไม่ทราบวงเงิน&rdquo;</b> กรุณากรอกจำนวนเงินเบิกจ่ายจริงและเลขที่หนังสือด้านล่าง
            </span>
          </div>
        )}

        {/* Status Selector */}
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
          {(
            [
              { key: 'disbursed', label: 'เบิกจ่ายแล้ว (ตัดงบ)' },
              { key: 'committed', label: 'ก่อหนี้ / ยืมเงิน (รอเบิก)' },
              { key: 'planned', label: 'วางแผน / ประมาณการ' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => handleStatusChange(opt.key)}
              className={`rounded-lg py-2 px-3 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                status === opt.key
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Unknown Amount Toggle ("ยังไม่ทราบวงเงิน") */}
        {!quickDisburseMode && (
          <label
            className={`flex items-start gap-3 rounded-xl border px-4 py-3 cursor-pointer transition-colors ${
              isUnknownAmount
                ? 'bg-violet-50 border-violet-300 text-violet-950'
                : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <input
              type="checkbox"
              checked={isUnknownAmount}
              onChange={(e) => handleToggleUnknownAmount(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
            />
            <div className="text-xs leading-relaxed">
              <div className="font-semibold text-sm flex items-center gap-1.5">
                ยังไม่ทราบวงเงิน
                {isUnknownAmount && (
                  <span className="rounded-full bg-violet-200/80 px-2 py-0.5 text-[10px] font-bold text-violet-900">
                    เปิดใช้งาน
                  </span>
                )}
              </div>
              <p className="text-slate-500 mt-0.5">
                ติ๊กเลือกเมื่อก่อหนี้ผูกพันหรือยืมเงินแล้วแต่ยังไม่ทราบยอดเงินแน่นอน (ระบบจะแสดงป้าย &ldquo;ยังไม่ทราบวงเงิน&rdquo; และยังติดตามแจ้งเตือนครบ 30 วันให้ตามปกติ)
              </p>
            </div>
          </label>
        )}

        {/* 30-Day Commitment Disbursement Callout */}
        {status === 'committed' && (
          <div className="rounded-xl bg-amber-50/80 border border-amber-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2 text-xs text-amber-950">
              <CalendarClock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold">ติดตามแจ้งเตือนการเบิกเงิน (30 วันนับแต่วันก่อหนี้ผูกพัน)</div>
                {dueDate30 && (
                  <div className="text-amber-800 mt-0.5">
                    ครบกำหนดเบิกจ่ายภายใน 30 วัน:{' '}
                    <b className="text-amber-950">{formatThaiDate(dueDate30, true)}</b>
                  </div>
                )}
              </div>
            </div>
            <div className="shrink-0">
              <label className="block text-[11px] font-medium text-amber-900 mb-1">วันที่ก่อหนี้ผูกพัน / ยืมเงิน</label>
              <input
                type="date"
                value={commitmentDate}
                onChange={(e) => setCommitmentDate(e.target.value)}
                className="rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-amber-600 focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Live Remaining Preview */}
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm ${
            isOverBudget
              ? 'bg-rose-50 border-rose-300 text-rose-800'
              : 'bg-teal-50/70 border-teal-200 text-teal-900'
          }`}
        >
          <div>
            <span className="text-xs opacity-80 block">คงเหลือโครงการปัจจุบัน</span>
            <span className="font-semibold tabular-nums">{formatBaht(project.remaining_budget, true)}</span>
          </div>
          <div className="text-right">
            <span className="text-xs opacity-80 block">
              {isUnknownAmount ? 'สถานะวงเงิน' : 'คาดการณ์คงเหลือหลังบันทึก'}
            </span>
            {isUnknownAmount ? (
              <span className="inline-flex items-center rounded-md bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800">
                ยังไม่ทราบวงเงิน (ยังไม่หักยอด)
              </span>
            ) : (
              <span className={`font-bold tabular-nums ${isOverBudget ? 'text-rose-700' : 'text-teal-800'}`}>
                {formatBaht(projectedRemaining, true)}
              </span>
            )}
          </div>
          {isOverBudget && (
            <div className="w-full flex items-center gap-1.5 text-xs font-medium text-rose-700 pt-1">
              <AlertCircle className="w-4 h-4 shrink-0" />
              คำเตือน: ยอดเบิกจ่ายเกินวงเงินงบประมาณคงเหลือของโครงการ!
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">
              รายการ <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="เช่น ค่าตรวจวิเคราะห์ น้ำแข็ง / ค่าเบี้ยเลี้ยง Pre อนุญาต ในเวลา"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          {project.sub_allocations.length > 0 && (
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">
                ตัดจากวงเงินย่อย (หน่วยงาน/อำเภอ)
              </label>
              <select
                value={subAllocationId}
                onChange={(e) => setSubAllocationId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              >
                <option value="">— ไม่ระบุ (ตัดจากงบรวมโครงการ) —</option>
                {project.sub_allocations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (คงเหลือ {formatBaht(s.remaining ?? s.allocated_amount)} / {formatBaht(s.allocated_amount)} บาท)
                  </option>
                ))}
              </select>
              {subProjectedRemaining !== null && subProjectedRemaining < 0 && (
                <p className="text-xs text-rose-600 mt-1">
                  คำเตือน: ยอดเบิกเกินวงเงินย่อยของ {selectedSub?.name} ({formatBaht(subProjectedRemaining, true)})
                </p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">หนังสือขออนุมัติ</label>
            <input
              type="text"
              value={approvalDoc}
              onChange={(e) => setApprovalDoc(e.target.value)}
              placeholder="เช่น ที่ นบ 0033.06/..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              จำนวนเงินก่อหนี้/ผูกพัน (บาท)
            </label>
            <input
              type="number"
              step="0.01"
              disabled={isUnknownAmount}
              value={isUnknownAmount ? '' : committedAmount}
              onChange={(e) => {
                setCommittedAmount(e.target.value);
                if (status === 'disbursed' && (!isEdit || quickDisburseMode)) {
                  setDisbursedAmount(e.target.value);
                }
              }}
              placeholder={isUnknownAmount ? 'ยังไม่ทราบวงเงิน' : '0.00'}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium tabular-nums focus:border-teal-600 focus:outline-none disabled:bg-violet-50 disabled:border-violet-200 disabled:text-violet-700 disabled:placeholder:text-violet-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">เลขที่หนังสือเบิกจ่าย</label>
            <input
              type="text"
              value={disbursementDoc}
              onChange={(e) => setDisbursementDoc(e.target.value)}
              placeholder="เช่น นบ 0033.06/1015 ลงวันที่ 18 กพ 2569"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              จำนวนเงินเบิกจ่ายจริง (บาท)
            </label>
            <input
              type="number"
              step="0.01"
              disabled={status !== 'disbursed' || isUnknownAmount}
              value={status === 'disbursed' && !isUnknownAmount ? disbursedAmount : '0'}
              onChange={(e) => {
                setDisbursedAmount(e.target.value);
                if (!committedAmount || quickDisburseMode) setCommittedAmount(e.target.value);
              }}
              placeholder="0.00"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-teal-800 tabular-nums focus:border-teal-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">วันที่เอกสาร / วันที่เบิกจ่าย</label>
            <input
              type="date"
              value={txDate}
              onChange={(e) => setTxDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              เดือน / ปี (เว้นว่างให้สร้างอัตโนมัติ)
            </label>
            <input
              type="text"
              value={monthLabel}
              onChange={(e) => setMonthLabel(e.target.value)}
              placeholder="เช่น พ.ย. 69 หรือ ก.ย. 69"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">หมายเหตุ</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="เช่น รอเลขที่หนังสือ / โอนเงินแล้ว / รอใบเสนอราคา"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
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
            {saving ? 'กำลังบันทึก...' : quickDisburseMode ? 'ยืนยันเบิกจ่าย' : isEdit ? 'บันทึกการแก้ไข' : 'บันทึกรายการตัดงบ'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
