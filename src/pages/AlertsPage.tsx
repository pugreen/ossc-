import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  BellRing,
  Calendar,
  CalendarClock,
  CheckCircle2,
  FlaskConical,
  Lock,
  RotateCcw,
  Save,
} from 'lucide-react';
import { api } from '../api';
import type { AppSettings, Project } from '../types';
import { formatBaht, formatThaiDate, getAlertStyle } from '../utils/format';

interface AlertsPageProps {
  onSelectProject: (id: number) => void;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}

export function AlertsPage({ onSelectProject, onChanged, onNotify }: AlertsPageProps) {
  const [loading, setLoading] = useState(true);
  const [effectiveToday, setEffectiveToday] = useState('');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [overdue, setOverdue] = useState<Project[]>([]);
  const [warning1m, setWarning1m] = useState<Project[]>([]);
  const [upcoming, setUpcoming] = useState<Project[]>([]);
  const [safe, setSafe] = useState<Project[]>([]);
  const [closed, setClosed] = useState<Project[]>([]);
  const [atRiskBudget, setAtRiskBudget] = useState(0);

  const [alertDaysInput, setAlertDaysInput] = useState('30');
  const [simDateInput, setSimDateInput] = useState('');
  const [browserNotif, setBrowserNotif] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await api.getAlerts();
      setEffectiveToday(data.effective_today);
      setSettings(data.settings);
      setOverdue(data.overdue);
      setWarning1m(data.warning_1m);
      setUpcoming(data.upcoming);
      setSafe(data.safe);
      setClosed(data.closed);
      setAtRiskBudget(data.at_risk_budget);
      setAlertDaysInput(String(data.settings.alert_days_before_close));
      setSimDateInput(data.settings.simulated_date);
      setBrowserNotif(data.settings.browser_notifications);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveSettings = async (overrideSimDate?: string) => {
    setSavingSettings(true);
    try {
      const nextSim = overrideSimDate !== undefined ? overrideSimDate : simDateInput;
      await api.updateSettings({
        alert_days_before_close: parseInt(alertDaysInput, 10) || 30,
        browser_notifications: browserNotif,
        simulated_date: nextSim,
      });
      await load();
      onChanged();
      onNotify(
        nextSim
          ? `เปิดโหมดจำลองวันที่ ${formatThaiDate(nextSim)} แล้ว — ระบบคำนวณการแจ้งเตือนใหม่ทันที`
          : 'บันทึกการตั้งค่าการแจ้งเตือนเรียบร้อยแล้ว'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestBrowserNotif = async () => {
    if (!('Notification' in window)) {
      onNotify('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนเดสก์ท็อป');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      onNotify('กรุณาอนุญาตการแจ้งเตือน (Allow Notifications) ในเบราว์เซอร์ก่อน');
      return;
    }
    const count = warning1m.length + overdue.length;
    new Notification('แจ้งเตือนระบบตัดงบประมาณ สสจ.นนทบุรี', {
      body:
        count > 0
          ? `พบ ${count} โครงการใกล้ปิดงบ/ค้างปิดยอด คงเหลือรวม ${formatBaht(atRiskBudget, true)}`
          : 'ระบบแจ้งเตือนล่วงหน้า 1 เดือนก่อนปิดโครงการทำงานปกติทุกปีงบประมาณ',
    });
    onNotify('ส่งการแจ้งเตือนทดสอบไปยังเบราว์เซอร์แล้ว');
  };

  const handleQuickClose = async (p: Project) => {
    if (!window.confirm(`ยืนยันปิดโครงการ "${p.name}" (คงเหลือ ${formatBaht(p.remaining_budget, true)})?`)) return;
    await api.closeProject(p.id, 'ปิดโครงการจากศูนย์แจ้งเตือน');
    await load();
    onChanged();
    onNotify(`ปิดโครงการ "${p.name}" เรียบร้อยแล้ว`);
  };

  const renderProjectRow = (p: Project) => {
    const st = getAlertStyle(p.alert.level);
    return (
      <div
        key={p.id}
        className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-4 hover:border-teal-300 transition-colors"
      >
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              ปีงบ {p.fiscal_year_be}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.bg} ${st.text} ${st.border}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
              {p.alert.message}
            </span>
            {p.allocation_status === 'pending' && (
              <span className="rounded-md bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-800">
                รอจัดสรรจริง
              </span>
            )}
          </div>
          <h4 className="font-semibold text-slate-900 truncate">{p.name}</h4>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 tabular-nums">
            <span>ปิดโครงการ: <b className="text-slate-700">{formatThaiDate(p.close_date)}</b></span>
            <span>เริ่มเตือน 1 เดือน: <b className="text-amber-700">{formatThaiDate(p.alert.alert_start_date)}</b></span>
            <span>เบิกจ่ายแล้ว: <b className="text-sky-700">{p.disbursement_pct.toFixed(1)}%</b></span>
            <span>คงเหลือ: <b className="text-emerald-700">{formatBaht(p.remaining_budget, true)}</b></span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {p.project_status === 'active' && (
            <button
              type="button"
              onClick={() => handleQuickClose(p)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              ปิดโครงการ
            </button>
          )}
          <button
            type="button"
            onClick={() => onSelectProject(p.id)}
            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 cursor-pointer"
          >
            เปิดบัญชีคุมยอด
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  };

  if (loading || !settings) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center text-slate-500">
        กำลังคำนวณสถานะการแจ้งเตือนปิดโครงการ...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BellRing className="w-6 h-6 text-amber-600" />
            ศูนย์แจ้งเตือนก่อนปิดโครงการล่วงหน้า 1 เดือน (ทุกปี)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            ระบบตรวจสอบวันปิดโครงการ (ปกติ 30 กันยายนของทุกปีงบประมาณ) และแจ้งเตือนอัตโนมัติล่วงหน้า {settings.alert_days_before_close} วัน
          </p>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs text-slate-600">
          วันที่อ้างอิงปัจจุบัน:{' '}
          <span className="font-bold text-slate-900">{formatThaiDate(effectiveToday, true)}</span>
          {settings.simulated_date && (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
              โหมดจำลอง
            </span>
          )}
        </div>
      </div>

      {/* Annual Cycle Visual Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0F524A] via-[#136A5F] to-[#177D70] p-5 text-white shadow-sm">
        <div className="text-xs font-medium text-teal-100 mb-3 flex items-center gap-1.5">
          <Calendar className="w-4 h-4" />
          วงรอบการแจ้งเตือนอัตโนมัติประจำปีงบประมาณ (ทำงานต่อเนื่องทุกปี 2569 → 2570 → 2571 → ...)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl bg-white/10 border border-white/15 p-3.5">
            <div className="text-xs text-teal-100">1. เปิดปีงบประมาณ</div>
            <div className="text-lg font-bold mt-0.5">1 ตุลาคม ของทุกปี</div>
            <p className="text-xs text-teal-50/80 mt-1">เริ่มเบิกจ่าย / ยกยอดโครงการคงเดิมหรือปรับโครงสร้างใหม่</p>
          </div>
          <div className="rounded-xl bg-amber-400/20 border border-amber-300/50 p-3.5">
            <div className="text-xs text-amber-200 font-semibold">2. เริ่มแจ้งเตือนล่วงหน้า 1 เดือนอัตโนมัติ</div>
            <div className="text-lg font-bold mt-0.5 text-amber-100">31 สิงหาคม (ก่อนปิด {settings.alert_days_before_close} วัน)</div>
            <p className="text-xs text-amber-50/90 mt-1">แถบแจ้งเตือนสีส้ม-แดง + นับถอยหลัง + แจ้งเตือนเบราว์เซอร์</p>
          </div>
          <div className="rounded-xl bg-rose-400/20 border border-rose-300/40 p-3.5">
            <div className="text-xs text-rose-200 font-semibold">3. วันปิดโครงการ / สิ้นปีงบประมาณ</div>
            <div className="text-lg font-bold mt-0.5">30 กันยายน ของทุกปี</div>
            <p className="text-xs text-rose-50/90 mt-1">สรุปยอดเบิกจ่าย ปิดบัญชีคุมยอด (หากยังไม่ปิดจะแจ้งเตือนค้างปิด)</p>
          </div>
        </div>
      </div>

      {/* Settings & Date Simulator Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Alert Settings */}
        <div className="lg:col-span-6 rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-teal-700" />
              ตั้งค่าเงื่อนไขแจ้งเตือนประจำปี
            </h2>
            <button
              type="button"
              onClick={handleTestBrowserNotif}
              className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
            >
              ทดสอบแจ้งเตือนเบราว์เซอร์
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                เตือนล่วงหน้าก่อนปิดโครงการ (วัน)
              </label>
              <input
                type="number"
                min={1}
                max={180}
                value={alertDaysInput}
                onChange={(e) => setAlertDaysInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold tabular-nums focus:border-teal-600 focus:outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">ค่ามาตรฐาน 30 วัน (1 เดือนก่อนปิดงบ)</p>
            </div>
            <div className="flex flex-col justify-between">
              <label className="flex items-center gap-2 text-sm text-slate-700 mt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={browserNotif}
                  onChange={(e) => setBrowserNotif(e.target.checked)}
                  className="h-4 w-4 rounded text-teal-600"
                />
                เปิดการแจ้งเตือนผ่านเบราว์เซอร์
              </label>
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => handleSaveSettings()}
                className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                บันทึกการตั้งค่า
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Date Simulator */}
        <div className="lg:col-span-6 rounded-2xl bg-amber-50/70 border border-amber-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-950 flex items-center gap-1.5">
              <FlaskConical className="w-4 h-4 text-amber-700" />
              ทดสอบระบบแจ้งเตือนล่วงหน้า 1 เดือน (จำลองวันที่)
            </h2>
            {settings.simulated_date && (
              <button
                type="button"
                onClick={() => {
                  setSimDateInput('');
                  handleSaveSettings('');
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                กลับสู่วันที่จริง
              </button>
            )}
          </div>
          <p className="text-xs text-amber-900/80">
            ลองกดปุ่มจำลองวันที่เพื่อดูการทำงานจริงของระบบแจ้งเตือนก่อนปิดงบประมาณปี 2570 (ปิด 30 ก.ย. 2570)
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSimDateInput('2027-08-31');
                handleSaveSettings('2027-08-31');
              }}
              className="rounded-lg bg-white border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              จำลอง 31 ส.ค. 2570 (เหลือ 30 วัน)
            </button>
            <button
              type="button"
              onClick={() => {
                setSimDateInput('2027-09-23');
                handleSaveSettings('2027-09-23');
              }}
              className="rounded-lg bg-white border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
            >
              จำลอง 23 ก.ย. 2570 (ด่วน! เหลือ 7 วัน)
            </button>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <input
              type="date"
              value={simDateInput}
              onChange={(e) => setSimDateInput(e.target.value)}
              className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-sm"
            />
            <button
              type="button"
              onClick={() => handleSaveSettings(simDateInput)}
              className="rounded-xl bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 cursor-pointer"
            >
              ใช้วันที่นี้
            </button>
          </div>
        </div>
      </div>

      {/* Bucket 1: Within 1 Month Warning */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-amber-900 flex items-center gap-2">
            <BellRing className="w-5 h-5 text-amber-600" />
            กำลังอยู่ในช่วงเตือนล่วงหน้า 1 เดือน ({warning1m.length} โครงการ)
          </h3>
        </div>
        {warning1m.length > 0 ? (
          <div className="space-y-2.5">{warning1m.map(renderProjectRow)}</div>
        ) : (
          <div className="rounded-xl bg-white border border-slate-200 px-5 py-6 text-sm text-slate-500 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ณ วันที่ {formatThaiDate(effectiveToday)} ยังไม่มีโครงการที่เข้าสู่หน้าต่างแจ้งเตือน 1 เดือน (ลองกดปุ่ม &ldquo;จำลอง 31 ส.ค. 2570&rdquo; ด้านบนเพื่อทดสอบ!)
          </div>
        )}
      </div>

      {/* Bucket 2: Overdue / Unclosed */}
      {overdue.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-600" />
            เลยกำหนดปิดโครงการแล้ว แต่ยังไม่ปิดยอด ({overdue.length} โครงการ)
          </h3>
          <div className="space-y-2.5">{overdue.map(renderProjectRow)}</div>
        </div>
      )}

      {/* Bucket 3: Upcoming / Safe */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-teal-700" />
          โครงการที่เปิดดำเนินการตามกำหนดการ ({upcoming.length + safe.length} โครงการ)
        </h3>
        <div className="space-y-2.5">
          {[...upcoming, ...safe].map(renderProjectRow)}
          {upcoming.length + safe.length === 0 && (
            <div className="rounded-xl bg-white border border-slate-200 px-5 py-5 text-sm text-slate-400">
              ไม่มีโครงการที่อยู่ในสถานะปกติ
            </div>
          )}
        </div>
      </div>

      {/* Bucket 4: Closed */}
      {closed.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-slate-500 flex items-center gap-2">
            <Lock className="w-4 h-4" />
            ปิดโครงการเรียบร้อยแล้ว ({closed.length} โครงการ)
          </h3>
          <div className="space-y-2.5 opacity-80">{closed.map(renderProjectRow)}</div>
        </div>
      )}
    </div>
  );
}
