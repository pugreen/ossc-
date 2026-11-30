import type { AlertLevel } from '../types';

export function formatBaht(amount: number | undefined | null, showSymbol = false): string {
  const n = Number(amount || 0);
  const formatted = n.toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return showSymbol ? `${formatted} บาท` : formatted;
}

export function formatCompactBaht(amount: number): string {
  const n = Number(amount || 0);
  if (Math.abs(n) >= 1_000_000) {
    return `${(n / 1_000_000).toLocaleString('th-TH', { maximumFractionDigits: 2 })} ล.`;
  }
  if (Math.abs(n) >= 1_000) {
    return `${(n / 1_000).toLocaleString('th-TH', { maximumFractionDigits: 1 })} พัน`;
  }
  return n.toLocaleString('th-TH', { maximumFractionDigits: 0 });
}

const THAI_MONTHS_SHORT = [
  '',
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

const THAI_MONTHS_FULL = [
  '',
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

export function formatThaiDate(iso: string | undefined | null, fullMonth = false): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '-';
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const months = fullMonth ? THAI_MONTHS_FULL : THAI_MONTHS_SHORT;
  return `${d} ${months[m]} ${y + 543}`;
}

export function formatFiscalPeriod(yearBe: number): string {
  return `1 ต.ค. ${yearBe - 1} – 30 ก.ย. ${yearBe}`;
}

export function getAlertStyle(level: AlertLevel): {
  bg: string;
  text: string;
  border: string;
  dot: string;
  label: string;
} {
  switch (level) {
    case 'overdue':
      return {
        bg: 'bg-rose-50',
        text: 'text-rose-700',
        border: 'border-rose-200',
        dot: 'bg-rose-600',
        label: 'เลยกำหนดปิดงบ',
      };
    case 'urgent':
      return {
        bg: 'bg-red-50',
        text: 'text-red-700',
        border: 'border-red-200',
        dot: 'bg-red-600 animate-pulse',
        label: 'ด่วนมาก (ใกล้ปิดงบ)',
      };
    case 'warning':
      return {
        bg: 'bg-amber-50',
        text: 'text-amber-800',
        border: 'border-amber-300',
        dot: 'bg-amber-500 animate-pulse',
        label: 'เตือนล่วงหน้า 1 เดือน',
      };
    case 'upcoming':
      return {
        bg: 'bg-sky-50',
        text: 'text-sky-700',
        border: 'border-sky-200',
        dot: 'bg-sky-500',
        label: 'ใกล้ถึงรอบเตือน',
      };
    case 'closed':
      return {
        bg: 'bg-slate-100',
        text: 'text-slate-600',
        border: 'border-slate-200',
        dot: 'bg-slate-400',
        label: 'ปิดโครงการแล้ว',
      };
    default:
      return {
        bg: 'bg-emerald-50',
        text: 'text-emerald-700',
        border: 'border-emerald-200',
        dot: 'bg-emerald-500',
        label: 'ปกติ',
      };
  }
}
