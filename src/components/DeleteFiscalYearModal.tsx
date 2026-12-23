import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Database,
  FileSpreadsheet,
  Lock,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import type { FiscalYearSummary } from '../types';
import { formatBaht, formatFiscalPeriod } from '../utils/format';
import { Modal } from './Modal';

interface DeleteFiscalYearModalProps {
  open: boolean;
  fiscalYear: FiscalYearSummary | null;
  onClose: () => void;
  onDeleted: (deletedYearBe: number) => void;
}

const COOLDOWN_TOTAL_SECONDS = 180; // 3 minutes

function formatMmSs(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function DeleteFiscalYearModal({
  open,
  fiscalYear,
  onClose,
  onDeleted,
}: DeleteFiscalYearModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Round 1 checkboxes
  const [ackPermanent, setAckPermanent] = useState(false);
  const [ackBackup, setAckBackup] = useState(false);

  // Round 2 confirmation phrase
  const [typedPhrase, setTypedPhrase] = useState('');

  // Round 3 server ticket + 3-minute countdown
  const [ticket, setTicket] = useState('');
  const [unlockAtMs, setUnlockAtMs] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(COOLDOWN_TOTAL_SECONDS);
  const [finalConfirmChecked, setFinalConfirmChecked] = useState(false);

  const [requestingTicket, setRequestingTicket] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  // Reset all state whenever modal opens/closes or fiscal year changes
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setAckPermanent(false);
    setAckBackup(false);
    setTypedPhrase('');
    setTicket('');
    setUnlockAtMs(0);
    setSecondsLeft(COOLDOWN_TOTAL_SECONDS);
    setFinalConfirmChecked(false);
    setRequestingTicket(false);
    setDeleting(false);
    setError('');
  }, [open, fiscalYear?.year_be]);

  // Accurate wall-clock 3-minute countdown timer during Round 3
  useEffect(() => {
    if (!open || step !== 3 || !unlockAtMs) return;

    const tick = () => {
      const diffSec = Math.max(0, Math.ceil((unlockAtMs - Date.now()) / 1000));
      setSecondsLeft(diffSec);
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [open, step, unlockAtMs]);

  if (!fiscalYear) return null;

  const expectedPhrase = `ลบปีงบประมาณ ${fiscalYear.year_be}`;
  const isPhraseMatch = typedPhrase.trim() === expectedPhrase;
  const elapsedSec = Math.min(COOLDOWN_TOTAL_SECONDS, Math.max(0, COOLDOWN_TOTAL_SECONDS - secondsLeft));
  const progressPct = Math.round((elapsedSec / COOLDOWN_TOTAL_SECONDS) * 100);
  const cooldownDone = step === 3 && secondsLeft <= 0;

  const handleProceedToRound3 = async () => {
    if (!isPhraseMatch) return;
    setRequestingTicket(true);
    setError('');
    try {
      const res = await api.requestDeleteFiscalYearTicket(fiscalYear.year_be);
      setTicket(res.delete_ticket);
      const targetMs = Date.now() + res.cooldown_seconds * 1000;
      setUnlockAtMs(targetMs);
      setSecondsLeft(res.cooldown_seconds);
      setFinalConfirmChecked(false);
      setStep(3);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRequestingTicket(false);
    }
  };

  const handleFinalDelete = async () => {
    if (!cooldownDone || !finalConfirmChecked || !ticket) return;
    setDeleting(true);
    setError('');
    try {
      await api.deleteFiscalYear(fiscalYear.year_be, ticket, expectedPhrase);
      onDeleted(fiscalYear.year_be);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`ลบปีงบประมาณ พ.ศ. ${fiscalYear.year_be}`}
      subtitle="ต้องยืนยันความแน่ใจครบ 3 รอบ พร้อมคูลดาวน์นับถอยหลัง 3 นาทีในรอบที่ 3 เพื่อป้องกันการลบข้อมูลโดยไม่ตั้งใจ"
      maxWidth="2xl"
    >
      <div className="space-y-5">
        {/* 3-Round Stepper */}
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { num: 1, title: 'รอบที่ 1', desc: 'รับทราบผลกระทบ' },
              { num: 2, title: 'รอบที่ 2', desc: 'พิมพ์ข้อความยืนยัน' },
              { num: 3, title: 'รอบที่ 3', desc: 'คูลดาวน์ 3 นาที' },
            ] as const
          ).map((s) => {
            const done = step > s.num;
            const active = step === s.num;
            return (
              <div
                key={s.num}
                className={`rounded-xl border px-3 py-2.5 text-xs transition-colors ${
                  active
                    ? 'border-rose-400 bg-rose-50 text-rose-900 font-semibold'
                    : done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? 'bg-rose-600 text-white'
                        : done
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {done ? '✓' : s.num}
                  </span>
                  <span>{s.title}</span>
                </div>
                <div className="mt-1 text-[11px] opacity-85">{s.desc}</div>
              </div>
            );
          })}
        </div>

        {/* Impact Summary Card */}
        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-600 mt-0.5 shrink-0" />
            <div className="text-xs text-rose-950 space-y-1">
              <div className="text-sm font-bold text-rose-800">
                คำเตือน: ข้อมูลทั้งหมดของปีงบประมาณ {fiscalYear.year_be} ({formatFiscalPeriod(fiscalYear.year_be)}) จะถูกลบถาวร!
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 tabular-nums">
                <div className="rounded-lg bg-white/80 border border-rose-200/80 px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-500 block">จำนวนโครงการ</span>
                  <span className="font-bold text-rose-800">{fiscalYear.project_count} โครงการ</span>
                </div>
                <div className="rounded-lg bg-white/80 border border-rose-200/80 px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-500 block">งบได้รับจัดสรรรวม</span>
                  <span className="font-bold text-slate-900">{formatBaht(fiscalYear.total_allocated)} ฿</span>
                </div>
                <div className="rounded-lg bg-white/80 border border-rose-200/80 px-2.5 py-1.5">
                  <span className="text-[11px] text-slate-500 block">เบิกจ่ายสะสม</span>
                  <span className="font-bold text-sky-800">{formatBaht(fiscalYear.total_disbursed)} ฿</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-rose-200/70 text-xs">
            <span className="text-rose-800 font-medium">แนะนำสำรองเก็บไว้ก่อนลบ:</span>
            <a
              href={`/api/excel/export/year/${fiscalYear.year_be}`}
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-rose-200 px-2.5 py-1 font-medium text-emerald-800 hover:bg-emerald-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              ส่งออก Excel ปี {fiscalYear.year_be}
            </a>
            <a
              href="/api/backup/export"
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-rose-200 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
            >
              <Database className="w-3.5 h-3.5" />
              สำรองฐานข้อมูล (.json)
            </a>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-100 border border-rose-300 px-4 py-3 text-sm text-rose-800 font-medium">
            {error}
          </div>
        )}

        {/* ==================== ROUND 1 ==================== */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="text-sm font-bold text-slate-900">
              ยืนยันความแน่ใจรอบที่ 1 / 3 — ตรวจสอบและรับทราบผลกระทบ
            </div>

            <div className="space-y-2.5">
              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={ackPermanent}
                  onChange={(e) => setAckPermanent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-xs sm:text-sm text-slate-700">
                  ข้าพเจ้ารับทราบว่า โครงการทั้งหมด ({fiscalYear.project_count} โครงการ), วงเงินย่อย, รายการก่อหนี้/เบิกจ่าย และประวัติการแก้ไขของปีงบประมาณ <b>{fiscalYear.year_be}</b> จะถูกลบถาวรและไม่สามารถย้อนกลับได้
                </span>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={ackBackup}
                  onChange={(e) => setAckBackup(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-xs sm:text-sm text-slate-700">
                  ข้าพเจ้าได้ตรวจสอบแล้วว่าไม่จำเป็นต้องใช้ข้อมูลปีงบประมาณ {fiscalYear.year_be} หรือได้ดาวน์โหลดไฟล์สำรองเรียบร้อยแล้ว
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={!ackPermanent || !ackBackup}
                onClick={() => {
                  setError('');
                  setStep(2);
                }}
                className="rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
              >
                ยืนยันรอบที่ 1 → ไปรอบที่ 2
              </button>
            </div>
          </div>
        )}

        {/* ==================== ROUND 2 ==================== */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="text-sm font-bold text-slate-900">
              ยืนยันความแน่ใจรอบที่ 2 / 3 — พิมพ์ข้อความยืนยันให้ตรงทุกตัวอักษร
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs text-slate-600">
                กรุณาพิมพ์ข้อความต่อไปนี้ในช่องด้านล่างเพื่อยืนยันว่าต้องการลบปีงบประมาณ {fiscalYear.year_be}:
              </p>
              <div className="inline-block rounded-lg bg-white border border-rose-200 px-3 py-1.5 text-sm font-bold text-rose-700 select-all">
                {expectedPhrase}
              </div>

              <input
                type="text"
                autoFocus
                value={typedPhrase}
                onChange={(e) => setTypedPhrase(e.target.value)}
                placeholder={`พิมพ์: ${expectedPhrase}`}
                className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm font-medium focus:outline-none ${
                  typedPhrase.length === 0
                    ? 'border-slate-300 focus:border-rose-500'
                    : isPhraseMatch
                      ? 'border-emerald-500 ring-2 ring-emerald-500/20 text-emerald-900'
                      : 'border-rose-400 focus:border-rose-600 text-rose-900'
                }`}
              />

              {typedPhrase.length > 0 && (
                <div className={`text-xs font-medium flex items-center gap-1 ${isPhraseMatch ? 'text-emerald-700' : 'text-rose-600'}`}>
                  {isPhraseMatch ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> ข้อความยืนยันถูกต้อง — พร้อมเข้าสู่รอบที่ 3 (คูลดาวน์ 3 นาที)
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" /> ข้อความยังไม่ตรงกับ &ldquo;{expectedPhrase}&rdquo;
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-between gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                ← ย้อนกลับรอบที่ 1
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={!isPhraseMatch || requestingTicket}
                  onClick={handleProceedToRound3}
                  className="rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40 cursor-pointer"
                >
                  {requestingTicket ? 'กำลังเริ่มนับถอยหลัง...' : 'ยืนยันรอบที่ 2 → นับถอยหลัง 3 นาที'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== ROUND 3 (3-MINUTE COOLDOWN) ==================== */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="text-sm font-bold text-rose-800 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              ยืนยันความแน่ใจรอบที่ 3 / 3 — คูลดาวน์นับถอยหลัง 3 นาทีก่อนลบถาวร
            </div>

            <div
              className={`rounded-2xl border p-6 text-center space-y-3 ${
                cooldownDone
                  ? 'border-rose-300 bg-rose-50/80'
                  : 'border-amber-300 bg-amber-50/70'
              }`}
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                {cooldownDone
                  ? 'ครบเวลาคูลดาวน์ 3 นาทีแล้ว — ปุ่มลบถาวรถูกปลดล็อก'
                  : 'กรุณารอเวลาคูลดาวน์ 3 นาทีเพื่อทบทวนความแน่ใจก่อนลบถาวร'}
              </div>

              <div
                className={`text-5xl font-extrabold tabular-nums tracking-tight ${
                  cooldownDone ? 'text-rose-700' : 'text-amber-700'
                }`}
              >
                {formatMmSs(secondsLeft)}
              </div>

              <div className="max-w-md mx-auto space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-white/90 border border-slate-200 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      cooldownDone ? 'bg-rose-600' : 'bg-amber-500'
                    }`}
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>ผ่านไปแล้ว {formatMmSs(elapsedSec)}</span>
                  <span>{progressPct}% ของ 03:00</span>
                </div>
              </div>

              {!cooldownDone && (
                <p className="text-xs text-amber-900/80">
                  ระบบล็อกปุ่มลบทั้งฝั่งหน้าเว็บและเซิร์ฟเวอร์จนกว่าจะครบ 3 นาที (คุณสามารถกดยกเลิกได้ทุกเมื่อ)
                </p>
              )}
            </div>

            {cooldownDone && (
              <label className="flex items-start gap-3 rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={finalConfirmChecked}
                  onChange={(e) => setFinalConfirmChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-rose-400 text-rose-600 focus:ring-rose-500"
                />
                <span className="text-xs sm:text-sm font-semibold text-rose-900">
                  ยืนยันความแน่ใจรอบที่ 3 (ครั้งสุดท้าย) — ต้องการลบปีงบประมาณ {fiscalYear.year_be} และข้อมูลทั้งหมดอย่างถาวรทันที
                </span>
              </label>
            )}

            <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                ยกเลิกการลบ (ปลอดภัย)
              </button>

              <button
                type="button"
                disabled={!cooldownDone || !finalConfirmChecked || deleting}
                onClick={handleFinalDelete}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:bg-slate-300 disabled:text-slate-600 cursor-pointer shadow-xs"
              >
                {!cooldownDone ? (
                  <>
                    <Lock className="w-4 h-4" />
                    รอคูลดาวน์ {formatMmSs(secondsLeft)} เพื่อปลดล็อกปุ่มลบ
                  </>
                ) : deleting ? (
                  'กำลังลบปีงบประมาณ...'
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    ยืนยันลบรอบที่ 3 (ลบปี {fiscalYear.year_be} ถาวร)
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
