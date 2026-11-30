import { AlertTriangle, BellRing, ChevronRight } from 'lucide-react';
import type { Project } from '../types';
import { formatBaht } from '../utils/format';

interface AlertBannerProps {
  overdue: Project[];
  warning1m: Project[];
  atRiskBudget: number;
  onOpenAlerts: () => void;
}

export function AlertBanner({ overdue, warning1m, atRiskBudget, onOpenAlerts }: AlertBannerProps) {
  const total = overdue.length + warning1m.length;
  if (total === 0) return null;

  const isUrgent = warning1m.length > 0;

  return (
    <div
      className={`no-print rounded-2xl border px-4 py-3.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 ${
        isUrgent
          ? 'bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 border-amber-300'
          : 'bg-gradient-to-r from-rose-50 to-orange-50 border-rose-200'
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            isUrgent ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
          } shadow-sm`}
        >
          {isUrgent ? <BellRing className="w-5 h-5 animate-bounce" /> : <AlertTriangle className="w-5 h-5" />}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">
              {warning1m.length > 0
                ? `แจ้งเตือนก่อนปิดโครงการล่วงหน้า 1 เดือน: พบ ${warning1m.length} โครงการใกล้ปิดงบ!`
                : `พบ ${overdue.length} โครงการที่เลยกำหนดปิดโครงการและยังไม่ปิดยอด`}
            </span>
            {warning1m.length > 0 && overdue.length > 0 && (
              <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-800">
                + ค้างปิดยอด {overdue.length} โครงการ
              </span>
            )}
          </div>
          <p className="text-sm text-slate-600 mt-0.5">
            งบประมาณคงเหลือที่ต้องเร่งรัดเบิกจ่ายหรือปิดโครงการรวม{' '}
            <span className="font-semibold text-rose-700 tabular-nums">{formatBaht(atRiskBudget, true)}</span>
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onOpenAlerts}
        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
      >
        ตรวจสอบรายการแจ้งเตือน
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}
