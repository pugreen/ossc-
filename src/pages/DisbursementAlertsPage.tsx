import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Clock,
  HelpCircle,
  Timer,
} from 'lucide-react';
import { api } from '../api';
import type {
  DisbursementAlertItem,
  DisbursementAlertLevel,
  DisbursementAlertsSummary,
  ProjectDetail,
  Transaction,
} from '../types';
import { formatBaht, formatThaiDate } from '../utils/format';
import { TransactionModal } from '../components/TransactionModal';

interface DisbursementAlertsPageProps {
  onSelectProject: (id: number) => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}

function getDisbursementStyle(level: DisbursementAlertLevel) {
  switch (level) {
    case 'overdue':
      return {
        bg: 'bg-rose-50',
        text: 'text-rose-700',
        border: 'border-rose-200',
        dot: 'bg-rose-600 animate-pulse',
        bar: 'bg-rose-600',
        label: 'เกินกำหนด 30 วัน',
      };
    case 'urgent':
      return {
        bg: 'bg-red-50',
        text: 'text-red-700',
        border: 'border-red-200',
        dot: 'bg-red-600 animate-pulse',
        bar: 'bg-red-500',
        label: 'ด่วน (เหลือ ≤ 7 วัน)',
      };
    case 'warning':
      return {
        bg: 'bg-amber-50',
        text: 'text-amber-800',
        border: 'border-amber-300',
        dot: 'bg-amber-500',
        bar: 'bg-amber-500',
        label: 'ใกล้ครบ 30 วัน',
      };
    default:
      return {
        bg: 'bg-sky-50',
        text: 'text-sky-700',
        border: 'border-sky-200',
        dot: 'bg-sky-500',
        bar: 'bg-teal-600',
        label: 'อยู่ในรอบ 30 วัน',
      };
  }
}

export function DisbursementAlertsPage({
  onSelectProject,
  onChanged,
  onNotify,
}: DisbursementAlertsPageProps) {
  const [data, setData] = useState<DisbursementAlertsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'overdue' | 'soon' | 'unknown'>('all');

  // Quick disburse modal state directly from this page
  const [modalProject, setModalProject] = useState<ProjectDetail | null>(null);
  const [modalTx, setModalTx] = useState<Transaction | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.getDisbursementAlerts();
      setData(res);
    } catch (err) {
      onNotify((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleOpenQuickDisburse = async (item: DisbursementAlertItem) => {
    try {
      const res = await api.getProjectDetail(item.project_id);
      const tx = res.project.transactions.find((t) => t.id === item.transaction_id) ?? null;
      if (!tx) {
        onNotify('ไม่พบรายการก่อหนี้ในโครงการนี้');
        return;
      }
      setModalProject(res.project);
      setModalTx(tx);
      setModalOpen(true);
    } catch (err) {
      onNotify((err as Error).message);
    }
  };

  const handleSaveQuickDisburse = async (payload: Record<string, unknown>, txId?: number) => {
    if (!txId) return;
    await api.updateTransaction(txId, payload);
    await load();
    onChanged();
    onNotify('บันทึกการเบิกจ่ายเรียบร้อยแล้ว รายการถูกนำออกจากแจ้งเตือนรอเบิกเงิน');
  };

  if (loading || !data) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center text-slate-500">
        กำลังโหลดรายการแจ้งเตือนการเบิกเงิน (30 วันนับแต่วันก่อหนี้ผูกพัน)...
      </div>
    );
  }

  const filteredItems = data.items.filter((item) => {
    if (filter === 'overdue') return item.alert_level === 'overdue';
    if (filter === 'soon') return item.alert_level === 'urgent' || item.alert_level === 'warning';
    if (filter === 'unknown') return item.is_unknown_amount;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Banknote className="w-6 h-6 text-teal-700" />
            แจ้งเตือนการเบิกเงิน (30 วันนับแต่วันก่อหนี้ผูกพัน / ยืมเงิน)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            ดึงข้อมูลอัตโนมัติจากรายการสถานะ <b className="text-slate-700">ก่อหนี้ผูกพัน / ยืมเงิน (รอเบิก)</b> ทุกโครงการที่เปิดดำเนินการ เพื่อติดตามเร่งรัดเบิกจ่ายภายใน {data.window_days} วัน
          </p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs text-slate-600 shrink-0">
          วันที่อ้างอิง:{' '}
          <span className="font-bold text-slate-900">{formatThaiDate(data.effective_today, true)}</span>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>รายการก่อหนี้/ยืมเงินรอเบิกทั้งหมด</span>
            <Clock className="w-4 h-4 text-teal-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900 tabular-nums">{data.items.length}</span>
            <span className="text-xs text-slate-500">รายการ</span>
          </div>
          {data.unknown_amount_count > 0 && (
            <div className="mt-1.5 text-xs text-violet-700 font-medium">
              ยังไม่ทราบวงเงิน {data.unknown_amount_count} รายการ
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-rose-50/70 border border-rose-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-rose-800 font-medium">
            <span>เกินกำหนด 30 วันแล้ว</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-rose-700 tabular-nums">{data.overdue_count}</span>
            <span className="text-xs text-rose-700">รายการ</span>
          </div>
          <div className="mt-1.5 text-xs text-rose-700/80">ต้องเร่งรัดทำเบิกจ่ายทันที</div>
        </div>

        <div className="rounded-2xl bg-amber-50/70 border border-amber-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-amber-900 font-medium">
            <span>ด่วน / ใกล้ครบ 30 วัน</span>
            <Timer className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-800 tabular-nums">
              {data.urgent_count + data.warning_count}
            </span>
            <span className="text-xs text-amber-800">รายการ</span>
          </div>
          <div className="mt-1.5 text-xs text-amber-800/80">
            ด่วน (≤ 7 วัน): {data.urgent_count} • ใกล้ครบ: {data.warning_count}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ยอดก่อหนี้ค้างเบิกรวม (ที่ทราบวงเงิน)</span>
            <Banknote className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sky-800 tabular-nums">
            {formatBaht(data.total_pending_amount)}
            <span className="text-xs font-normal text-slate-500 ml-1">บาท</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500">ยังไม่รวมรายการที่ยังไม่ทราบวงเงิน</div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'all', label: `ทั้งหมด (${data.items.length})` },
            { key: 'overdue', label: `เกิน 30 วัน (${data.overdue_count})` },
            { key: 'soon', label: `ใกล้ครบ 30 วัน (${data.urgent_count + data.warning_count})` },
            { key: 'unknown', label: `ยังไม่ทราบวงเงิน (${data.unknown_amount_count})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors cursor-pointer ${
              filter === tab.key
                ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Items List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <div className="text-base font-semibold text-slate-900">
            ไม่มีรายการก่อหนี้ผูกพัน / ยืมเงินค้างเบิกในหมวดนี้
          </div>
          <p className="text-xs text-slate-500">
            เมื่อมีการบันทึกรายการสถานะ &ldquo;ก่อหนี้ / ยืมเงิน (รอเบิก)&rdquo; ในโครงการใดๆ ระบบจะนำมาแสดงและนับเวลา 30 วันให้อัตโนมัติที่นี่
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const st = getDisbursementStyle(item.alert_level);
            const progressPct = Math.min(100, Math.max(4, Math.round((Math.max(0, item.days_elapsed) / data.window_days) * 100)));

            return (
              <div
                key={item.transaction_id}
                className="rounded-2xl bg-white border border-slate-200/90 p-5 shadow-xs hover:border-teal-300 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0 flex-1">
                    {/* Badges */}
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                        ปีงบ {item.fiscal_year_be}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.bg} ${st.text} ${st.border}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {item.alert_message}
                      </span>
                      {item.is_unknown_amount && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 border border-violet-200 px-2.5 py-0.5 text-[11px] font-semibold text-violet-800">
                          <HelpCircle className="w-3 h-3" />
                          ยังไม่ทราบวงเงิน
                        </span>
                      )}
                      {item.sub_allocation_name && (
                        <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800">
                          {item.sub_allocation_name}
                        </span>
                      )}
                    </div>

                    {/* Title & Project */}
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{item.description}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        โครงการ: <span className="font-medium text-slate-700">{item.project_name}</span>
                        {item.approval_doc ? ` • หนังสือขออนุมัติ: ${item.approval_doc}` : ''}
                      </p>
                    </div>

                    {/* 30-Day Progress Bar & Dates */}
                    <div className="max-w-xl space-y-1.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                          วันก่อหนี้ผูกพัน: <b className="text-slate-800">{formatThaiDate(item.commitment_date)}</b>
                        </span>
                        <span>
                          ครบกำหนด 30 วัน:{' '}
                          <b className={item.alert_level === 'overdue' ? 'text-rose-700' : 'text-amber-800'}>
                            {formatThaiDate(item.due_date)}
                          </b>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div className={`h-full rounded-full ${st.bar}`} style={{ width: `${progressPct}%` }} />
                      </div>
                    </div>

                    {item.notes && <p className="text-xs text-slate-500">หมายเหตุ: {item.notes}</p>}
                  </div>

                  {/* Right Amount + Action Buttons */}
                  <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                    <div className="text-left lg:text-right">
                      <div className="text-[11px] text-slate-500">วงเงินก่อหนี้/ยืมเงิน</div>
                      {item.is_unknown_amount ? (
                        <div className="text-sm font-bold text-violet-800 mt-0.5">ยังไม่ทราบวงเงิน</div>
                      ) : (
                        <div className="text-lg font-bold text-amber-800 tabular-nums">
                          {formatBaht(item.pending_amount, true)}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenQuickDisburse(item)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer shadow-xs"
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        บันทึกเบิกจ่าย
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectProject(item.project_id)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        เปิดโครงการ
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick Disburse Modal */}
      {modalProject && (
        <TransactionModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          project={modalProject}
          initialTx={modalTx}
          quickDisburseMode={true}
          onSave={handleSaveQuickDisburse}
        />
      )}
    </div>
  );
}
