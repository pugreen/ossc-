import * as XLSX from 'xlsx';
import type { ExcelImportPreviewProject, ProjectDetail } from '../src/types.ts';

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function sanitizeSheetName(raw: string, used: Set<string>): string {
  const cleaned = raw
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 27) || 'โครงการ';
  let candidate = cleaned;
  let n = 2;
  while (used.has(candidate)) {
    candidate = `${cleaned.slice(0, 24)}_${n++}`;
  }
  used.add(candidate);
  return candidate;
}

function formatThaiDateShort(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
  const [y, m, d] = iso.split('-').map(Number);
  const months = [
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
  return `${d} ${months[m]} ${y + 543}`;
}

function buildProjectSheet(project: ProjectDetail): XLSX.WorkSheet {
  const hasSubs = project.sub_allocations.length > 0;
  const startBe = project.fiscal_year_be - 1;
  const rows: (string | number)[][] = [
    [
      `บัญชีคุมยอดงบประมาณ ปี ${project.fiscal_year_be} (เริ่ม 1 ตุลาคม ${startBe} - 30 กันยายน ${project.fiscal_year_be})`,
    ],
    [
      'รหัสโครงการ',
      project.code || '-',
      'งบประมาณที่ได้รับจัดสรร',
      project.allocated_budget,
      'บาท',
      'ยอดในแผน',
      project.planned_budget,
      'สถานะงบ',
      project.allocation_status === 'allocated' ? 'ได้รับจัดสรรแล้ว (OK)' : 'รอจัดสรรจริง',
    ],
    [
      'หน่วยงาน',
      project.agency,
      'งวดที่ 1',
      project.installment1_amount,
      'ตามหนังสือที่',
      project.installment1_doc || '-',
      'วันปิดโครงการ',
      formatThaiDateShort(project.close_date),
    ],
    [
      'แผนงาน/โครงการ',
      project.name,
      'งวดที่ 2',
      project.installment2_amount,
      'ตามหนังสือที่',
      project.installment2_doc || '-',
      'แจ้งเตือนก่อนปิด',
      project.alert.message,
    ],
    [
      'แหล่งงบ/หมวดรายจ่าย',
      project.fund_source,
      'งวดที่ 3',
      project.installment3_amount,
      'ตามหนังสือที่',
      project.installment3_doc || '-',
      'วิธีตัดงบ',
      project.deduction_mode,
    ],
    [
      'หมายเหตุโครงการ',
      [project.allocation_note, project.notes].filter(Boolean).join(' | ') || '-',
    ],
    [],
  ];

  if (hasSubs) {
    rows.push(['สรุปวงเงินย่อยระดับหน่วยงาน/อำเภอ']);
    rows.push(['หน่วยงานย่อย', 'ยอดจัดสรรย่อย (บาท)', 'เบิกจ่ายแล้ว (บาท)', 'คงเหลือย่อย (บาท)', 'หมายเหตุ']);
    for (const s of project.sub_allocations) {
      rows.push([
        s.name,
        round2(s.allocated_amount),
        round2(s.disbursed_total ?? 0),
        round2(s.remaining ?? s.allocated_amount),
        s.notes || '',
      ]);
    }
    rows.push([]);
  }

  rows.push([
    'ก่อหนี้ผูกพัน/ยืมเงิน',
    '',
    '',
    '',
    '',
    'เบิกจ่าย',
  ]);

  const header = hasSubs
    ? [
        'ที่',
        'หนังสือขออนุมัติ',
        'รายการ',
        'หน่วยงานย่อย',
        'จำนวนเงินก่อหนี้',
        'เลขที่หนังสือเบิกจ่าย',
        'เดือน / ปี',
        'เบิกจ่าย',
        'รวมเงินที่ใช้จ่าย',
        'คงเหลือ',
        'สถานะ',
        'หมายเหตุ',
      ]
    : [
        'ที่',
        'หนังสือขออนุมัติ',
        'รายการ',
        'จำนวนเงินก่อหนี้',
        'เลขที่หนังสือเบิกจ่าย',
        'เดือน / ปี',
        'เบิกจ่าย',
        'รวมเงินที่ใช้จ่าย',
        'คงเหลือ',
        'สถานะ',
        'หมายเหตุ',
      ];
  rows.push(header);

  const statusLabel: Record<string, string> = {
    disbursed: 'เบิกจ่ายแล้ว',
    committed: 'ก่อหนี้/รอเบิก',
    planned: 'ประมาณการ',
  };

  for (const tx of project.transactions) {
    const committedCell: string | number = tx.is_unknown_amount
      ? 'ยังไม่ทราบวงเงิน'
      : round2(tx.committed_amount);
    if (hasSubs) {
      rows.push([
        tx.seq_no,
        tx.approval_doc || '',
        tx.description,
        tx.sub_allocation_name || '-',
        committedCell,
        tx.disbursement_doc || '',
        tx.month_label || formatThaiDateShort(tx.tx_date),
        round2(tx.disbursed_amount),
        round2(tx.running_disbursed ?? 0),
        round2(tx.running_remaining ?? project.allocated_budget),
        statusLabel[tx.status] || tx.status,
        tx.notes || '',
      ]);
    } else {
      rows.push([
        tx.seq_no,
        tx.approval_doc || '',
        tx.description,
        committedCell,
        tx.disbursement_doc || '',
        tx.month_label || formatThaiDateShort(tx.tx_date),
        round2(tx.disbursed_amount),
        round2(tx.running_disbursed ?? 0),
        round2(tx.running_remaining ?? project.allocated_budget),
        statusLabel[tx.status] || tx.status,
        tx.notes || '',
      ]);
    }
  }

  rows.push([]);
  rows.push([
    'สรุปยอดรวม',
    '',
    `รวม ${project.transactions.length} รายการ`,
    ...(hasSubs ? [''] : []),
    round2(project.total_committed),
    '',
    '',
    round2(project.total_disbursed),
    round2(project.total_disbursed),
    round2(project.remaining_budget),
    `เบิกจ่ายแล้ว ${project.disbursement_pct.toFixed(2)}%`,
    '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = hasSubs
    ? [
        { wch: 6 },
        { wch: 24 },
        { wch: 38 },
        { wch: 18 },
        { wch: 16 },
        { wch: 30 },
        { wch: 14 },
        { wch: 16 },
        { wch: 18 },
        { wch: 18 },
        { wch: 16 },
        { wch: 24 },
      ]
    : [
        { wch: 6 },
        { wch: 24 },
        { wch: 40 },
        { wch: 16 },
        { wch: 32 },
        { wch: 14 },
        { wch: 16 },
        { wch: 18 },
        { wch: 18 },
        { wch: 16 },
        { wch: 24 },
      ];
  return ws;
}

export function exportSingleProjectWorkbook(project: ProjectDetail): Buffer {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  const sheetName = sanitizeSheetName(project.code || project.name, used);
  XLSX.utils.book_append_sheet(wb, buildProjectSheet(project), sheetName);
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export function exportFiscalYearWorkbook(yearBe: number, projects: ProjectDetail[]): Buffer {
  const wb = XLSX.utils.book_new();
  const used = new Set<string>();

  const summaryRows: (string | number)[][] = [
    [`สรุปบัญชีคุมยอดงบประมาณ ปีงบประมาณ ${yearBe}`],
    [
      'ลำดับ',
      'รหัส',
      'ชื่อแผนงาน/โครงการ',
      'หน่วยงาน',
      'สถานะจัดสรร',
      'ยอดในแผน (บาท)',
      'งบได้รับจัดสรร (บาท)',
      'ก่อหนี้ผูกพัน (บาท)',
      'เบิกจ่ายจริง (บาท)',
      'คงเหลือ (บาท)',
      'ร้อยละเบิกจ่าย',
      'วันปิดโครงการ',
      'สถานะแจ้งเตือน',
    ],
  ];

  let sumPlanned = 0;
  let sumAllocated = 0;
  let sumCommitted = 0;
  let sumDisbursed = 0;
  let sumRemaining = 0;

  projects.forEach((p, idx) => {
    sumPlanned = round2(sumPlanned + p.planned_budget);
    sumAllocated = round2(sumAllocated + p.allocated_budget);
    sumCommitted = round2(sumCommitted + p.total_committed);
    sumDisbursed = round2(sumDisbursed + p.total_disbursed);
    sumRemaining = round2(sumRemaining + p.remaining_budget);

    summaryRows.push([
      idx + 1,
      p.code || '-',
      p.name,
      p.agency,
      p.allocation_status === 'allocated' ? 'ได้รับจัดสรรแล้ว' : 'รอจัดสรรจริง',
      round2(p.planned_budget),
      round2(p.allocated_budget),
      round2(p.total_committed),
      round2(p.total_disbursed),
      round2(p.remaining_budget),
      `${p.disbursement_pct.toFixed(2)}%`,
      formatThaiDateShort(p.close_date),
      p.alert.message,
    ]);
  });

  summaryRows.push([]);
  summaryRows.push([
    'รวมทั้งหมด',
    '',
    `${projects.length} โครงการ`,
    '',
    '',
    sumPlanned,
    sumAllocated,
    sumCommitted,
    sumDisbursed,
    sumRemaining,
    sumAllocated > 0 ? `${((sumDisbursed / sumAllocated) * 100).toFixed(2)}%` : '0.00%',
    '',
    '',
  ]);

  const summaryWs = XLSX.utils.aoa_to_sheet(summaryRows);
  summaryWs['!cols'] = [
    { wch: 8 },
    { wch: 14 },
    { wch: 46 },
    { wch: 30 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 32 },
  ];

  const sumName = sanitizeSheetName(`สรุปปี_${yearBe}`, used);
  XLSX.utils.book_append_sheet(wb, summaryWs, sumName);

  for (const p of projects) {
    const tabName = sanitizeSheetName(p.name, used);
    XLSX.utils.book_append_sheet(wb, buildProjectSheet(p), tabName);
  }

  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

// ======================== SMART EXCEL IMPORT PARSER ========================

function parseNum(val: unknown): number {
  if (typeof val === 'number' && !Number.isNaN(val)) return round2(val);
  if (val == null) return 0;
  const cleaned = String(val).replace(/,/g, '').trim();
  const match = cleaned.match(/-?\d+(?:\.\d+)?/);
  return match ? round2(parseFloat(match[0])) : 0;
}

function extractNumberAfter(text: string, regex: RegExp): number {
  const m = text.match(regex);
  if (!m) return 0;
  return parseNum(m[1]);
}

const THAI_MONTH_MAP: Record<string, number> = {
  มค: 1,
  'ม.ค.': 1,
  มกราคม: 1,
  กพ: 2,
  'ก.พ.': 2,
  กุมภาพันธ์: 2,
  มีค: 3,
  'มี.ค.': 3,
  มีนาคม: 3,
  เมย: 4,
  'เม.ย.': 4,
  เมษายน: 4,
  พค: 5,
  'พ.ค.': 5,
  พฤษภาคม: 5,
  มิย: 6,
  'มิ.ย.': 6,
  มิถุนายน: 6,
  กค: 7,
  'ก.ค.': 7,
  กรกฎาคม: 7,
  สค: 8,
  'ส.ค.': 8,
  สิงหาคม: 8,
  กย: 9,
  'ก.ย.': 9,
  กันยายน: 9,
  ตค: 10,
  'ต.ค.': 10,
  ตุลาคม: 10,
  พย: 11,
  'พ.ย.': 11,
  พฤศจิกายน: 11,
  ธค: 12,
  'ธ.ค.': 12,
  ธันวาคม: 12,
};

function inferDateFromThaiText(text: string): { tx_date: string; month_label: string } {
  if (!text) return { tx_date: '', month_label: '' };
  const s = text.replace(/\s+/g, ' ');
  const fullMatch = s.match(
    /(\d{1,2})\s*(ม\.?ค\.?|ก\.?พ\.?|มี\.?ค\.?|เม\.?ย\.?|พ\.?ค\.?|มิ\.?ย\.?|ก\.?ค\.?|ส\.?ค\.?|ก\.?ย\.?|ต\.?ค\.?|พ\.?ย\.?|ธ\.?ค\.?)\s*(\d{2,4})/
  );
  if (fullMatch) {
    const day = Math.min(31, Math.max(1, parseInt(fullMatch[1], 10)));
    const mKey = fullMatch[2].replace(/\./g, '');
    const month = THAI_MONTH_MAP[mKey] || 1;
    let yr = parseInt(fullMatch[3], 10);
    if (yr < 100) yr += 2500;
    const ce = yr > 2400 ? yr - 543 : yr;
    const shortBe = String(ce + 543).slice(-2);
    const shortMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return {
      tx_date: `${ce}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
      month_label: `${shortMonths[month]} ${shortBe}`,
    };
  }
  const ymMatch = s.match(
    /(ม\.?ค\.?|ก\.?พ\.?|มี\.?ค\.?|เม\.?ย\.?|พ\.?ค\.?|มิ\.?ย\.?|ก\.?ค\.?|ส\.?ค\.?|ก\.?ย\.?|ต\.?ค\.?|พ\.?ย\.?|ธ\.?ค\.?)\s*(\d{2,4})/
  );
  if (ymMatch) {
    const mKey = ymMatch[1].replace(/\./g, '');
    const month = THAI_MONTH_MAP[mKey] || 1;
    let yr = parseInt(ymMatch[2], 10);
    if (yr < 100) yr += 2500;
    const ce = yr > 2400 ? yr - 543 : yr;
    const shortBe = String(ce + 543).slice(-2);
    const shortMonths = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
    return {
      tx_date: `${ce}-${String(month).padStart(2, '0')}-15`,
      month_label: `${shortMonths[month]} ${shortBe}`,
    };
  }
  return { tx_date: '', month_label: '' };
}

export function parseExcelBuffer(buffer: Buffer, fallbackYearBe = 2570): ExcelImportPreviewProject[] {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const results: ExcelImportPreviewProject[] = [];

  for (const sheetName of wb.SheetNames) {
    if (sheetName.startsWith('สรุป')) continue;
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (!matrix || matrix.length < 3) continue;

    // Scan header area (first 15 rows)
    let fiscalYearBe = fallbackYearBe;
    let agency = 'สำนักงานคณะกรรมการอาหารและยา';
    let name = '';
    let planGroup = '';
    let fundSource = 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559';
    let deductionMode = 'ตัดเอง';
    let plannedBudget = 0;
    let allocatedBudget = 0;
    let allocationStatus: 'allocated' | 'pending' = 'allocated';
    let allocationNote = '';
    let inst1 = 0;
    let inst2 = 0;
    let inst3 = 0;
    let notes = '';

    let headerRowIdx = -1;

    for (let r = 0; r < Math.min(20, matrix.length); r++) {
      const row = matrix[r].map((c) => String(c ?? '').trim());
      const joined = row.join(' ');

      if (row.some((c) => c === 'รายการ') && row.some((c) => c.includes('เบิกจ่าย') || c.includes('จำนวนเงิน'))) {
        headerRowIdx = r;
        break;
      }

      const fyMatch = joined.match(/ปี\s*(?:งบประมาณ)?\s*(25\d{2})/);
      if (fyMatch && joined.includes('บัญชีคุมยอด')) {
        fiscalYearBe = parseInt(fyMatch[1], 10);
      }

      if (joined.includes('งบประมาณที่ได้รับจัดสรร')) {
        const amt = extractNumberAfter(joined, /งบประมาณที่ได้รับจัดสรร[^\d]*([\d,]+(?:\.\d+)?)/);
        if (amt > 0) allocatedBudget = amt;
        if (joined.includes('รอจัดสรร') || joined.includes('ยังไม่ได้เงิน')) {
          allocationStatus = 'pending';
          allocationNote = joined.replace(/\s+/g, ' ').trim();
        }
      }

      if (joined.includes('ยอดโครงการ') || joined.includes('ยอดในแผน')) {
        const projAmt = extractNumberAfter(joined, /ยอดโครงการ[^\d]*([\d,]+(?:\.\d+)?)/);
        const planAmt = extractNumberAfter(joined, /ยอดในแผน[^\d]*([\d,]+(?:\.\d+)?)/);
        if (projAmt > 0) allocatedBudget = projAmt;
        if (planAmt > 0) plannedBudget = planAmt;
        if (!allocationNote) allocationNote = joined.replace(/\s+/g, ' ').trim();
      }

      for (let c = 0; c < row.length; c++) {
        const cell = row[c];
        if (!cell) continue;
        if (cell.startsWith('หน่วยงาน')) {
          const val = cell.replace(/^หน่วยงาน\s*/, '').trim() || (row[c + 1] || '').trim();
          if (val && val !== 'หน่วยงาน') agency = val;
        }
        if (cell.startsWith('แผนงาน') || cell.startsWith('โครงการ')) {
          const val = cell.replace(/^แผนงาน\s*(?:\/โครงการ)?\s*/, '').trim() || (row[c + 1] || '').trim();
          if (val) {
            if (!name) name = val;
            else if (!planGroup) planGroup = val;
          }
        }
        if (cell.includes('เงินรายได้') || cell.includes('งบประมาณ สบส')) {
          fundSource = cell;
        }
        if (cell.includes('ตัดที่แผน')) deductionMode = 'ตัดที่แผน';
        if (cell.includes('ค่อยๆ ตัดงบไป')) notes = 'ค่อยๆ ตัดงบไป';

        if (cell.includes('งวดที่') && cell.includes('1')) {
          const amt = extractNumberAfter(cell, /งวดที่\s*1[^\d]*([\d,]+(?:\.\d+)?)/) || parseNum(row[c + 1]);
          if (amt > 0) inst1 = amt;
        }
        if (cell.includes('งวดที่') && cell.includes('2')) {
          const amt = extractNumberAfter(cell, /งวดที่\s*2[^\d]*([\d,]+(?:\.\d+)?)/) || parseNum(row[c + 1]);
          if (amt > 0) inst2 = amt;
        }
        if (cell.includes('งวดที่') && cell.includes('3')) {
          const amt = extractNumberAfter(cell, /งวดที่\s*3[^\d]*([\d,]+(?:\.\d+)?)/) || parseNum(row[c + 1]);
          if (amt > 0) inst3 = amt;
        }
      }
    }

    if (allocatedBudget === 0 && inst1 > 0) {
      allocatedBudget = round2(inst1 + inst2 + inst3);
    }
    if (plannedBudget === 0) plannedBudget = allocatedBudget;
    if (!name) name = planGroup || sheetName;

    const transactions: ExcelImportPreviewProject['transactions'] = [];

    if (headerRowIdx >= 0) {
      const hdr = matrix[headerRowIdx].map((c) => String(c ?? '').trim());
      const colApproval = hdr.findIndex((h) => h.includes('หนังสือขออนุมัติ'));
      const colDesc = hdr.findIndex((h) => h === 'รายการ');
      const colSubBudget = hdr.findIndex((h) => h.includes('ยอดรวมโครงการ'));
      const colSubName = hdr.findIndex((h) => h.includes('หน่วยงานย่อย'));
      const colCommitted = hdr.findIndex((h) => h.includes('จำนวนเงิน'));
      const colDoc = hdr.findIndex((h) => h.includes('เลขที่หนังสือ'));
      const colMonth = hdr.findIndex((h) => h.includes('เดือน'));
      const colDisbursed = hdr.findIndex((h, idx) => h === 'เบิกจ่าย' && idx > colDesc);

      for (let r = headerRowIdx + 1; r < matrix.length; r++) {
        const row = matrix[r];
        if (!row) continue;
        const firstCell = String(row[0] ?? '').trim();
        if (firstCell.includes('สรุปยอดรวม')) break;

        const desc = colDesc >= 0 ? String(row[colDesc] ?? '').trim() : '';
        const approvalDoc = colApproval >= 0 ? String(row[colApproval] ?? '').trim() : '';
        const committed = colCommitted >= 0 ? parseNum(row[colCommitted]) : 0;
        const disbursed = colDisbursed >= 0 ? parseNum(row[colDisbursed]) : 0;
        const doc = colDoc >= 0 ? String(row[colDoc] ?? '').trim() : '';
        const monthCell = colMonth >= 0 ? String(row[colMonth] ?? '').trim() : '';

        if (!desc && committed === 0 && disbursed === 0) continue;
        // Skip blank placeholder rows with no description
        if (!desc) continue;

        const inferred = inferDateFromThaiText(`${doc} ${monthCell} ${desc}`);
        const status: 'disbursed' | 'committed' | 'planned' =
          disbursed > 0 ? 'disbursed' : committed > 0 ? 'committed' : 'planned';

        const subBudget = colSubBudget >= 0 ? parseNum(row[colSubBudget]) : 0;
        const subName = colSubName >= 0 ? String(row[colSubName] ?? '').trim() : '';

        transactions.push({
          approval_doc: approvalDoc,
          description: desc,
          committed_amount: committed || disbursed,
          disbursement_doc: doc,
          month_label: monthCell || inferred.month_label,
          tx_date: inferred.tx_date,
          disbursed_amount: disbursed,
          status,
          ...(subName
            ? { sub_allocation_name: subName, sub_allocation_budget: subBudget }
            : {}),
        });
      }
    }

    if (allocatedBudget > 0 || transactions.length > 0 || name !== sheetName) {
      results.push({
        sheet_name: sheetName,
        fiscal_year_be: fiscalYearBe,
        name,
        agency,
        plan_group: planGroup,
        fund_source: fundSource,
        deduction_mode: deductionMode,
        planned_budget: plannedBudget,
        allocated_budget: allocatedBudget,
        allocation_status: allocationStatus,
        allocation_note: allocationNote,
        installment1_amount: inst1 || allocatedBudget,
        installment2_amount: inst2,
        installment3_amount: inst3,
        notes,
        transactions,
      });
    }
  }

  return results;
}
