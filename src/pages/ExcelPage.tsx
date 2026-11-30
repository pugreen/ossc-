import React, { useState } from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Upload,
  AlertCircle,
} from 'lucide-react';
import { api } from '../api';
import type { ExcelImportPreviewProject, FiscalYearSummary } from '../types';
import { formatBaht } from '../utils/format';

interface ExcelPageProps {
  fiscalYears: FiscalYearSummary[];
  currentYearBe: number;
  onChanged: () => void;
  onNotify: (msg: string) => void;
}

export function ExcelPage({ fiscalYears, currentYearBe, onChanged, onNotify }: ExcelPageProps) {
  const [fallbackYear, setFallbackYear] = useState(currentYearBe);
  const [overrideYear, setOverrideYear] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<ExcelImportPreviewProject[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setParsing(true);
    try {
      const res = await api.previewExcelImport(file, fallbackYear);
      setFileName(res.file_name);
      setPreview(res.projects);
      setSelectedIdx(new Set(res.projects.map((_, i) => i)));
      if (res.projects.length === 0) {
        setError('ไม่พบข้อมูลชีตบัญชีคุมยอดในไฟล์ที่อัปโหลด กรุณาตรวจสอบรูปแบบไฟล์');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    const chosen = preview.filter((_, i) => selectedIdx.has(i));
    if (chosen.length === 0) return;
    setImporting(true);
    setError('');
    try {
      const override = overrideYear ? parseInt(overrideYear, 10) : undefined;
      const res = await api.confirmExcelImport(chosen, override);
      setPreview([]);
      setFileName('');
      onChanged();
      onNotify(`นำเข้าข้อมูลสำเร็จ ${res.imported_projects} โครงการ (${res.imported_transactions} รายการตัดงบ)`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('การกู้คืนไฟล์สำรองจะแทนที่ข้อมูลทั้งหมดในระบบปัจจุบัน ยืนยันดำเนินการต่อ?')) {
      e.target.value = '';
      return;
    }
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await api.restoreBackup(json);
      onChanged();
      onNotify(`กู้คืนข้อมูลสำรองสำเร็จ (${res.restored_projects} โครงการ)`);
    } catch (err) {
      onNotify(`กู้คืนไม่สำเร็จ: ${(err as Error).message}`);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">นำเข้า / ส่งออกไฟล์ Excel และสำรองข้อมูล</h1>
        <p className="text-sm text-slate-500 mt-1">
          รองรับไฟล์รูปแบบ &ldquo;บัญชีคุมยอดงบประมาณ&rdquo; (.xlsx / .xls / .csv) ทั้งแบบหลายชีตและชีตเดี่ยว
        </p>
      </div>

      {/* Export Section */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
          <h2 className="text-base font-semibold text-slate-900">ส่งออกไฟล์ Excel (.xlsx) แยกรายปีงบประมาณ</h2>
        </div>
        <p className="text-xs text-slate-500">
          ไฟล์ที่ส่งออกจะประกอบด้วยชีต &ldquo;สรุปภาพรวมทั้งปี&rdquo; และแยกชีต &ldquo;บัญชีคุมยอดงบประมาณ&rdquo; รายโครงการครบทุกโครงการ
        </p>
        <div className="flex flex-wrap gap-3">
          {fiscalYears.map((fy) => (
            <a
              key={fy.year_be}
              href={`/api/excel/export/year/${fy.year_be}`}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-sm font-medium text-emerald-900 hover:bg-emerald-100 transition-colors"
            >
              <Download className="w-4 h-4 text-emerald-700" />
              ดาวน์โหลด Excel ปีงบประมาณ {fy.year_be} ({fy.project_count} โครงการ)
            </a>
          ))}
        </div>
      </div>

      {/* Import Section */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Upload className="w-5 h-5 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">นำเข้าไฟล์ Excel บัญชีคุมยอดงบประมาณ</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              ปีงบประมาณเริ่มต้น (กรณีในไฟล์ไม่ได้ระบุปี)
            </label>
            <input
              type="number"
              value={fallbackYear}
              onChange={(e) => setFallbackYear(parseInt(e.target.value, 10) || currentYearBe)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="md:col-span-2">
            <label className="flex items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed border-teal-300 bg-teal-50/40 px-4 py-3 text-sm font-medium text-teal-800 hover:bg-teal-50 cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              {parsing ? 'กำลังวิเคราะห์ชีตในไฟล์ Excel...' : 'เลือกไฟล์ .xlsx / .xls / .csv เพื่อตรวจสอบก่อนนำเข้า'}
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {preview.length > 0 && (
          <div className="space-y-4 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  ตัวอย่างข้อมูลที่อ่านได้จากไฟล์ &ldquo;{fileName}&rdquo; ({preview.length} โครงการ)
                </h3>
                <p className="text-xs text-slate-500">เลือกเฉพาะชีตที่ต้องการนำเข้า แล้วกดปุ่มยืนยัน</p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={overrideYear}
                  onChange={(e) => setOverrideYear(e.target.value)}
                  placeholder="บังคับนำเข้าปี (เช่น 2571)"
                  className="w-48 rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={importing || selectedIdx.size === 0}
                  onClick={handleConfirmImport}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {importing ? 'กำลังนำเข้า...' : `ยืนยันนำเข้า ${selectedIdx.size} โครงการ`}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                    <th className="py-2 px-3 w-10 text-center">เลือก</th>
                    <th className="py-2 px-3 text-left">ชื่อชีต / ชื่อโครงการ</th>
                    <th className="py-2 px-3 text-center">ปีงบฯ</th>
                    <th className="py-2 px-3 text-left">หน่วยงาน</th>
                    <th className="py-2 px-3 text-right">งบจัดสรร</th>
                    <th className="py-2 px-3 text-center">รายการเบิกจ่าย</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.map((p, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIdx.has(idx)}
                          onChange={(e) => {
                            const next = new Set(selectedIdx);
                            if (e.target.checked) next.add(idx);
                            else next.delete(idx);
                            setSelectedIdx(next);
                          }}
                        />
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-[11px] text-slate-400">ชีต: {p.sheet_name}</div>
                      </td>
                      <td className="py-2 px-3 text-center font-medium">{overrideYear || p.fiscal_year_be}</td>
                      <td className="py-2 px-3 text-slate-600">{p.agency}</td>
                      <td className="py-2 px-3 text-right font-semibold tabular-nums">
                        {formatBaht(p.allocated_budget)}
                      </td>
                      <td className="py-2 px-3 text-center">{p.transactions.length} รายการ</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Database Backup & Restore */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-slate-700" />
          <h2 className="text-base font-semibold text-slate-900">สำรองข้อมูลและกู้คืนฐานข้อมูล (JSON Backup)</h2>
        </div>
        <p className="text-xs text-slate-500">
          ข้อมูลทั้งหมดถูกจัดเก็บอัตโนมัติในฐานข้อมูล SQLite (`data/budget.sqlite`) คุณสามารถดาวน์โหลดไฟล์สำรองเพื่อเก็บไว้หรือย้ายเครื่องได้ทุกเมื่อ
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <a
            href="/api/backup/export"
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            ดาวน์โหลดไฟล์สำรองข้อมูล (.json)
          </a>
          <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Upload className="w-4 h-4" />
            กู้คืนจากไฟล์สำรอง (.json)
            <input type="file" accept=".json" onChange={handleRestoreBackup} className="hidden" />
          </label>
        </div>
      </div>
    </div>
  );
}
