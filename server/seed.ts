import { db, fiscalYearDates } from './db.ts';

interface SeedTx {
  approval_doc?: string;
  description: string;
  committed_amount: number;
  disbursement_doc?: string;
  tx_date?: string;
  month_label?: string;
  disbursed_amount: number;
  status: 'disbursed' | 'committed' | 'planned';
  sub_unit?: string;
  notes?: string;
}

interface SeedProject {
  fiscal_year_be: number;
  code?: string;
  name: string;
  plan_group?: string;
  agency: string;
  fund_source: string;
  deduction_mode?: string;
  planned_budget?: number;
  allocated_budget: number;
  allocation_status?: 'allocated' | 'pending';
  allocation_note?: string;
  installment1_amount?: number;
  installment1_doc?: string;
  installment2_amount?: number;
  installment2_doc?: string;
  installment3_amount?: number;
  installment3_doc?: string;
  is_recurring?: boolean;
  notes?: string;
  sub_allocations?: { name: string; allocated_amount: number; notes?: string }[];
  transactions: SeedTx[];
}

const SEED_PROJECTS: SeedProject[] = [
  // ======================== ปีงบประมาณ 2569 (1 ต.ค. 2568 - 30 ก.ย. 2569) ========================
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-01',
    name: 'แผนงาน คุ้มครอง สืบสานปณิธาน แม่แห่งแผ่นดิน (อสม.)',
    plan_group: 'แผนงานคุ้มครองผู้บริโภคฯ ปี 2569',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดเอง',
    planned_budget: 60000,
    allocated_budget: 60000,
    allocation_status: 'allocated',
    installment1_amount: 60000,
    is_recurring: true,
    notes: 'สถานะจัดสรร: OK',
    transactions: [],
  },
  {
    fiscal_year_be: 2569,
    code: 'DHSS-69-01',
    name: 'สนับสนุนภารกิจให้ สสจ. ตรวจประเมินสปา',
    plan_group: 'แผนงาน สบส. ปี 2569',
    agency: 'กรมสนับสนุนบริการสุขภาพ (สบส.)',
    fund_source: 'งบประมาณ สบส.',
    deduction_mode: 'ตัดเอง',
    planned_budget: 15600,
    allocated_budget: 15600,
    allocation_status: 'allocated',
    installment1_amount: 15600,
    is_recurring: true,
    notes: 'สถานะจัดสรร: OK',
    transactions: [
      {
        description: 'ประชุมเปรียบเทียบคดี 8 เม.ย. 69',
        committed_amount: 10000,
        disbursed_amount: 10000,
        tx_date: '2026-04-08',
        month_label: 'เม.ย. 69',
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-02',
    name: 'โครงการ RDU (การใช้ยาอย่างสมเหตุผล)',
    plan_group: 'แผนงานคุ้มครองผู้บริโภคฯ ปี 2569',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดเอง',
    planned_budget: 77000,
    allocated_budget: 77000,
    allocation_status: 'allocated',
    installment1_amount: 77000,
    is_recurring: true,
    notes: 'มีรายการก่อหนี้ผูกพันแล้ว รอดำเนินการเบิกจ่าย',
    transactions: [
      {
        description: 'โครงการ RDU จ.นนทบุรี',
        committed_amount: 37000,
        disbursed_amount: 0,
        status: 'committed',
        notes: 'รอเบิกจ่าย',
      },
      {
        description: 'โครงการ RDU อ.ปากเกร็ด',
        committed_amount: 40000,
        disbursed_amount: 0,
        status: 'committed',
        notes: 'รอเบิกจ่าย',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-03',
    name: 'โครงการพัฒนาสถานที่จำหน่ายเครื่องดื่มสู่มาตรฐาน น้ำแข็ง OK จ.นนทบุรี (งบจัดงาน/ป้าย)',
    plan_group: 'โครงการน้ำแข็ง OK ปีงบประมาณ พ.ศ. 2568-2569',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 133000,
    allocated_budget: 133000,
    allocation_status: 'allocated',
    installment1_amount: 133000,
    is_recurring: true,
    notes: 'ค่อยๆ ตัดงบไป',
    transactions: [
      {
        description: 'ค่าป้าย backdrop มอบป้ายน้ำแข็ง OK เดอะมอลล์',
        committed_amount: 12000,
        disbursement_doc: 'นบ 0033.06/1015 ลงวันที่ 18 กพ 2569',
        tx_date: '2026-02-18',
        month_label: 'ก.พ. 69',
        disbursed_amount: 12000,
        status: 'disbursed',
      },
      {
        description: 'ค่าป้าย backdrop งานที่ปัญญาภิวัฒน์',
        committed_amount: 19900,
        disbursement_doc: 'นบ 0033.06/3938 ลงวันที่ 9 กค 2569',
        tx_date: '2026-07-09',
        month_label: 'ก.ค. 69',
        disbursed_amount: 19900,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'DHSS-69-02',
    name: 'แผนงานประชุมเปรียบเทียบคดี / ประชุมอนุกรรมการสถานพยาบาล',
    plan_group: 'งบประมาณ (ตัดที่แผน)',
    agency: 'กรมสนับสนุนบริการสุขภาพ (สบส.)',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 51300,
    allocated_budget: 51300,
    allocation_status: 'pending',
    allocation_note: 'รอจัดสรรจริง ยังไม่ได้เงิน ณ 6 พ.ค. 69',
    installment1_amount: 0,
    is_recurring: true,
    notes: 'งบประมาณ (ตัดที่แผน) / ตัดเอง',
    transactions: [
      {
        description: 'สำรองจ่าย/ก่อหนี้ค่าประชุมเปรียบเทียบคดี',
        committed_amount: 10000,
        disbursed_amount: 0,
        status: 'committed',
        notes: 'รอรับจัดสรรเงินจริงก่อนเบิกจ่าย',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-04',
    name: 'แผนงาน คบส. จังหวัดนนทบุรี ปี 2569 (จัดสรรย่อยระดับอำเภอ/สสอ.)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี ปี 2569',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 100000,
    allocated_budget: 100000,
    allocation_status: 'allocated',
    installment1_amount: 100000,
    is_recurring: true,
    notes: 'งบ อย. (ตัดที่แผน) — มีวงเงินย่อยแยกตาม สสอ.',
    sub_allocations: [
      { name: 'สสอ.บางใหญ่', allocated_amount: 24560, notes: 'วงเงินโครงการย่อย สสอ.บางใหญ่' },
      { name: 'สสอ.ปากเกร็ด', allocated_amount: 15520, notes: 'วงเงินโครงการย่อย สสอ.ปากเกร็ด' },
    ],
    transactions: [
      {
        description: 'โครงการ สสอ.บางใหญ่',
        sub_unit: 'สสอ.บางใหญ่',
        committed_amount: 2732.4,
        disbursed_amount: 2732.4,
        tx_date: '2026-03-15',
        month_label: 'มี.ค. 69',
        status: 'disbursed',
      },
      {
        description: 'โครงการ สสอ.ปากเกร็ด ค่าเบี้ยเลี้ยง',
        sub_unit: 'สสอ.ปากเกร็ด',
        committed_amount: 4080,
        disbursed_amount: 4080,
        tx_date: '2026-09-10',
        month_label: 'ก.ย. 69',
        status: 'disbursed',
      },
      {
        description: 'โครงการ สสอ.ปากเกร็ด อาหารว่าง/เครื่องดื่ม',
        sub_unit: 'สสอ.ปากเกร็ด',
        committed_amount: 9520,
        disbursed_amount: 9520,
        tx_date: '2026-09-12',
        month_label: 'ก.ย. 69',
        status: 'disbursed',
      },
      {
        description: 'โครงการ สสอ.บางใหญ่ (งวดที่ 2)',
        sub_unit: 'สสอ.บางใหญ่',
        committed_amount: 15000,
        disbursed_amount: 15000,
        tx_date: '2026-09-20',
        month_label: 'ก.ย. 69',
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-05',
    name: 'โครงการ อย. น้อย (งบจัดสรร 125,000 บาท)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 125000,
    allocated_budget: 125000,
    allocation_status: 'allocated',
    installment1_amount: 125000,
    is_recurring: true,
    notes: 'ค่อยๆ ตัดงบไป (งบ อย. ตัดที่แผน)',
    transactions: [],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-06',
    name: 'โครงการพัฒนาความปลอดภัยของน้ำแข็งในสถานที่ผลิตและสถานที่ค้าส่งน้ำแข็งต้นแบบสู่มาตรฐาน',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 280029,
    allocated_budget: 250950,
    allocation_status: 'allocated',
    allocation_note: 'ยอดโครงการ 250,950 บาท / ยอดในแผน 280,029 บาท',
    installment1_amount: 250950,
    is_recurring: true,
    notes: 'งบ อย. (ตัดที่แผน)',
    transactions: [
      {
        description: 'ค่าตรวจวิเคราะห์ น้ำแข็ง',
        committed_amount: 24700,
        disbursement_doc: 'นบ 0033.06/664 ลงวันที่ 3 กพ 2569',
        tx_date: '2026-02-03',
        month_label: 'ก.พ. 69',
        disbursed_amount: 24700,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ น้ำแข็ง',
        committed_amount: 9500,
        disbursement_doc: 'นบ 0033.06/921 ลงวันที่ 12 กพ 2569',
        tx_date: '2026-02-12',
        month_label: 'ก.พ. 69',
        disbursed_amount: 9500,
        status: 'disbursed',
      },
      {
        description: 'จัดอบรม น้ำแข็ง แลปกิ้ง',
        committed_amount: 1435,
        disbursement_doc: 'นบ 0033.06/4997 ลงวันที่ 17 พย 2568',
        tx_date: '2025-11-17',
        month_label: 'พ.ย. 68',
        disbursed_amount: 1435,
        status: 'disbursed',
      },
      {
        description: 'ซื้อชุดตรวจ วันอบรม',
        committed_amount: 8529,
        disbursement_doc: 'นบ 0033.06/4836 ลงวันที่ 6 พย 2568',
        tx_date: '2025-11-06',
        month_label: 'พ.ย. 68',
        disbursed_amount: 8529,
        status: 'disbursed',
      },
      {
        description: 'ซื้อชุดตรวจ ในโครงการ',
        committed_amount: 149971.2,
        disbursement_doc: 'นบ 0033.06/5406 ลงวันที่ 2 ธค 2568',
        tx_date: '2025-12-02',
        month_label: 'ธ.ค. 68',
        disbursed_amount: 149971.2,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ น้ำแข็ง',
        committed_amount: 400,
        disbursement_doc: 'นบ 0033.06/1857 ลงวันที่ 31 มีค 2569',
        tx_date: '2026-03-31',
        month_label: 'มี.ค. 69',
        disbursed_amount: 400,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ น้ำแข็ง',
        committed_amount: 1900,
        disbursement_doc: 'นบ 0033.06/1857 ลงวันที่ 31 มีค 2569',
        tx_date: '2026-03-31',
        month_label: 'มี.ค. 69',
        disbursed_amount: 1900,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ น้ำแข็ง',
        committed_amount: 15200,
        disbursement_doc: 'นบ 0033.06/3229 ลงวันที่ 12 มิย 2569',
        tx_date: '2026-06-12',
        month_label: 'มิ.ย. 69',
        disbursed_amount: 15200,
        status: 'disbursed',
      },
      {
        description: 'ค่าป้ายตามโครงการ',
        committed_amount: 25900,
        disbursement_doc: 'นบ 0033.06/3283 ลงวันที่ 15 มิย 2569',
        tx_date: '2026-06-15',
        month_label: 'มิ.ย. 69',
        disbursed_amount: 25900,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-07',
    name: 'โครงการพัฒนาความปลอดภัยของน้ำดื่มในสถานที่ผลิตต้นแบบสู่มาตรฐาน “น้ำดื่ม OK” จ.นนทบุรี',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 209800,
    allocated_budget: 205750,
    allocation_status: 'allocated',
    allocation_note: 'ยอดโครงการ 205,750 บาท / ยอดในแผน 209,800 บาท',
    installment1_amount: 205750,
    is_recurring: true,
    notes: 'ค่อยๆ ตัดงบไป (คำนวณยอดคงเหลือจากยอดโครงการ 205,750 บาท)',
    transactions: [
      {
        description: 'ค่าตรวจวิเคราะห์ น้ำดื่ม',
        committed_amount: 10800,
        disbursement_doc: 'นบ 0033.06/4983 ลงวันที่ 17 พย 2568',
        tx_date: '2025-11-17',
        month_label: 'พ.ย. 68',
        disbursed_amount: 10800,
        status: 'disbursed',
      },
      {
        description: 'ค่าถุงซิปปราศจากเชื้อ',
        committed_amount: 600,
        disbursement_doc: 'นบ 0033.06/....... ลงวันที่ ...... เมย 2569',
        tx_date: '2026-04-15',
        month_label: 'เม.ย. 69',
        disbursed_amount: 600,
        status: 'disbursed',
      },
      {
        description: 'ค่าซื้อชุดตรวจ รอขออนุมัติเบิกจากก้อง',
        committed_amount: 54612.8,
        disbursement_doc: 'นบ 0033.06/........ (รอเลขพี่ก้อง)',
        tx_date: '2026-06-01',
        month_label: 'มิ.ย. 69',
        disbursed_amount: 54612.8,
        status: 'disbursed',
        notes: 'รอลงเลขที่หนังสือพี่ก้อง',
      },
      {
        description: 'ค่าอาหารว่างและเครื่องดื่ม',
        committed_amount: 700,
        disbursement_doc: 'นบ 0033.06/4943 ลงวันที่ 28 สค 2569',
        tx_date: '2026-08-28',
        month_label: 'ส.ค. 69',
        disbursed_amount: 700,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-08',
    name: 'โครงการพัฒนาสถานที่จำหน่ายเครื่องดื่มสู่มาตรฐาน น้ำแข็ง OK จ.นนทบุรี (งบหลัก 468,550)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 468550,
    allocated_budget: 468550,
    allocation_status: 'allocated',
    installment1_amount: 468550,
    is_recurring: true,
    notes: 'ค่อยๆ ตัดงบไป',
    transactions: [
      {
        description: 'ค่าซื้อแอลกอฮอล์',
        committed_amount: 1749.45,
        disbursement_doc: 'นบ 0033.06/3118 ลงวันที่ 20 พย 2568',
        tx_date: '2025-11-20',
        month_label: 'พ.ย. 68',
        disbursed_amount: 1749.45,
        status: 'disbursed',
      },
      {
        description: 'ค่าถุง sterile',
        committed_amount: 1250,
        disbursement_doc: 'นบ 0033.06/5485 ลงวันที่ 4 ธค 2568',
        tx_date: '2025-12-04',
        month_label: 'ธ.ค. 68',
        disbursed_amount: 1250,
        status: 'disbursed',
      },
      {
        description: 'ป้าย น้ำแข็ง OK',
        committed_amount: 25000,
        disbursement_doc: 'นบ 0033.06/942 ลงวันที่ 13 กพ 2569',
        tx_date: '2026-02-13',
        month_label: 'ก.พ. 69',
        disbursed_amount: 25000,
        status: 'disbursed',
      },
      {
        description: 'ค่าวิเคราะห์ น้ำแข็ง',
        committed_amount: 13000,
        disbursement_doc: 'นบ 0033.06/3563 ลงวันที่ 23 มิย 2569',
        tx_date: '2026-06-23',
        month_label: 'มิ.ย. 69',
        disbursed_amount: 13000,
        status: 'disbursed',
      },
      {
        description: 'ค่าวิเคราะห์ น้ำแข็ง',
        committed_amount: 3600,
        disbursement_doc: 'นบ 0033.06/3832 ลงวันที่ 3 กค 2569',
        tx_date: '2026-07-03',
        month_label: 'ก.ค. 69',
        disbursed_amount: 3600,
        status: 'disbursed',
      },
      {
        description: 'ค่าวิเคราะห์ น้ำแข็ง',
        committed_amount: 4200,
        disbursement_doc: 'นบ 0033.06/3944 ลงวันที่ 10 กค 2569',
        tx_date: '2026-07-10',
        month_label: 'ก.ค. 69',
        disbursed_amount: 4200,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-09',
    name: 'โครงการพัฒนาศักยภาพ รร. อย. น้อย และเครือข่าย บวร. ห่างไกลโรค NCD',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 160000,
    allocated_budget: 160000,
    allocation_status: 'allocated',
    installment1_amount: 160000,
    is_recurring: true,
    notes: 'มีรายการโล่และเข็มกลัดวางแผนรอจัดซื้อเพิ่ม',
    transactions: [
      {
        description: 'ค่าชุดทดสอบ',
        committed_amount: 18973.24,
        disbursement_doc: 'นบ 0033.06/707 ลงวันที่ 4 กพ 2569',
        tx_date: '2026-02-04',
        month_label: 'ก.พ. 69',
        disbursed_amount: 18973.24,
        status: 'disbursed',
      },
      {
        description: 'ไม้พันสำลี',
        committed_amount: 600,
        disbursement_doc: 'นบ 0033.06/708 ลงวันที่ 4 กพ 2569',
        tx_date: '2026-02-04',
        month_label: 'ก.พ. 69',
        disbursed_amount: 600,
        status: 'disbursed',
      },
      {
        description: 'ค่าชุดทดสอบ โคลิฟอร์ม',
        committed_amount: 41195,
        disbursement_doc: 'นบ 0033.06/706 ลงวันที่ 4 กพ 2569',
        tx_date: '2026-02-04',
        month_label: 'ก.พ. 69',
        disbursed_amount: 41195,
        status: 'disbursed',
      },
      {
        description: 'อบรม ประชุม อย. น้อย',
        committed_amount: 46930,
        disbursement_doc: 'นบ 0033.06/249 ลงวันที่ 14 กพ 2569',
        tx_date: '2026-02-14',
        month_label: 'ก.พ. 69',
        disbursed_amount: 46930,
        status: 'disbursed',
      },
      {
        description: 'เกียรติบัตร',
        committed_amount: 4000,
        disbursement_doc: 'นบ 0033.06/227 ลงวันที่ 13 มีค 2569',
        tx_date: '2026-03-13',
        month_label: 'มี.ค. 69',
        disbursed_amount: 4000,
        status: 'disbursed',
      },
      {
        description: 'ตะกร้า',
        committed_amount: 6600,
        disbursement_doc: 'นบ 0033.06/227 ลงวันที่ 13 มีค 2569',
        tx_date: '2026-03-13',
        month_label: 'มี.ค. 69',
        disbursed_amount: 6600,
        status: 'disbursed',
      },
      {
        description: 'โล่รางวัล (ประมาณการ)',
        committed_amount: 8000,
        disbursed_amount: 0,
        status: 'planned',
        notes: 'รายการประมาณการจากเอกสารคุมยอด',
      },
      {
        description: 'เข็มกลัด (ประมาณการ)',
        committed_amount: 5000,
        disbursed_amount: 0,
        status: 'planned',
        notes: 'รายการประมาณการจากเอกสารคุมยอด',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-10',
    name: 'แผนงานตรวจวิเคราะห์ผลิตภัณฑ์สุขภาพ (คบส. จ.นนทบุรี)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 166300,
    allocated_budget: 166300,
    allocation_status: 'allocated',
    installment1_amount: 166300,
    is_recurring: true,
    notes: 'งบ อย. (ตัดที่แผน)',
    transactions: [
      {
        description: 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์',
        committed_amount: 60000,
        disbursement_doc: 'นบ 0033.06/969 ลงวันที่ 16 กพ 69',
        tx_date: '2026-02-16',
        month_label: 'ก.พ. 69',
        disbursed_amount: 60000,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์',
        committed_amount: 13600,
        disbursement_doc: 'นบ 0033.06/1332 ลงวันที่ 10 มีค 69',
        tx_date: '2026-03-10',
        month_label: 'มี.ค. 69',
        disbursed_amount: 13600,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์',
        committed_amount: 4900,
        disbursement_doc: 'นบ 0033.06/1514 ลงวันที่ 16 มีค 69',
        tx_date: '2026-03-16',
        month_label: 'มี.ค. 69',
        disbursed_amount: 4900,
        status: 'disbursed',
      },
      {
        description: 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์',
        committed_amount: 16000,
        disbursement_doc: 'นบ 0033.06/1662 ลงวันที่ 20 มีค 69',
        tx_date: '2026-03-20',
        month_label: 'มี.ค. 69',
        disbursed_amount: 16000,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-11',
    name: 'ค่าเช่าระบบ Call Center และค่าบริการ LINE Official',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 447000,
    allocated_budget: 447000,
    allocation_status: 'allocated',
    installment1_amount: 447000,
    is_recurring: true,
    notes: 'โครงการประจำปี ตัดจ่ายค่าบริการรายเดือน',
    transactions: [
      {
        description: 'ค่าเช่าระบบ call center',
        committed_amount: 420000,
        disbursement_doc: 'นบ 0033.06/3343 ลงวันที่ 21 สค 2568',
        tx_date: '2025-10-01',
        month_label: 'ต.ค. 68',
        disbursed_amount: 420000,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน ต.ค. 68',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/371 ลงวันที่ 7 พย 2568',
        tx_date: '2025-11-07',
        month_label: 'พ.ย. 68',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน พ.ย. 68',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/4868 ลงวันที่ 10 พย 2568',
        tx_date: '2025-11-10',
        month_label: 'พ.ย. 68',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน ธ.ค. 68',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/5465 ลงวันที่ 4 ธค 2568',
        tx_date: '2025-12-04',
        month_label: 'ธ.ค. 68',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน ม.ค. 69',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/208 ลงวันที่ 13 มค 2569',
        tx_date: '2026-01-13',
        month_label: 'ม.ค. 69',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน ก.พ. 69',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/631 ลงวันที่ 2 กพ 2569',
        tx_date: '2026-02-02',
        month_label: 'ก.พ. 69',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line premium ID/ปี',
        committed_amount: 475.08,
        disbursement_doc: 'นบ 0033.06/632 ลงวันที่ 2 กพ 2569',
        tx_date: '2026-02-02',
        month_label: 'ก.พ. 69',
        disbursed_amount: 475.08,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน มี.ค. 69',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/1234 ลงวันที่ 4 มีค 2569',
        tx_date: '2026-03-04',
        month_label: 'มี.ค. 69',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน เม.ย. 69',
        committed_amount: 1904.6,
        disbursement_doc: 'นบ 0033.06/2090 ลงวันที่ 10 เมย 2569',
        tx_date: '2026-04-10',
        month_label: 'เม.ย. 69',
        disbursed_amount: 1904.6,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน พ.ค./มิ.ย./ก.ค. 69',
        committed_amount: 5713.8,
        disbursement_doc: 'นบ 0033.06/3839 ลงวันที่ 3 กค 2569',
        tx_date: '2026-07-03',
        month_label: 'ก.ค. 69',
        disbursed_amount: 5713.8,
        status: 'disbursed',
      },
      {
        description: 'ค่า line เดือน ส.ค./ก.ย. 69',
        committed_amount: 3809.2,
        disbursement_doc: 'นบ 0033.06/5073 ลงวันที่ 2 กย 2569',
        tx_date: '2026-09-02',
        month_label: 'ก.ย. 69',
        disbursed_amount: 3809.2,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-12',
    name: 'งบดำเนินงาน คบส. จังหวัดนนทบุรี (งวดที่ 1 - 90,000 บาท)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 90000,
    allocated_budget: 90000,
    allocation_status: 'allocated',
    installment1_amount: 90000,
    is_recurring: true,
    notes: 'งบ อย. (ตัดที่แผน)',
    transactions: [],
  },
  {
    fiscal_year_be: 2569,
    code: 'FDA-69-13',
    name: 'ค่าวัสดุสำนักงาน ซองจดหมาย และหมึกพิมพ์ (คบส. จ.นนทบุรี)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 150000,
    allocated_budget: 150000,
    allocation_status: 'allocated',
    installment1_amount: 150000,
    is_recurring: true,
    notes: 'งบ อย. (ตัดที่แผน)',
    transactions: [
      {
        approval_doc: 'ที่ นบ 0033.06/165 ลว 12 ตค 66',
        description: 'ซื้อซอง จม.',
        committed_amount: 0,
        disbursed_amount: 0,
        status: 'disbursed',
        notes: 'บันทึกอ้างอิงเอกสารเดิม',
      },
      {
        approval_doc: 'ที่ นบ 0033.06/151 ลว 16 มค 67',
        description: 'ซื้อหมึกพิมพ์',
        committed_amount: 89024,
        disbursed_amount: 89024,
        tx_date: '2026-01-16',
        month_label: 'ม.ค. 69',
        status: 'disbursed',
      },
    ],
  },

  // ======================== ปีงบประมาณ 2570 (1 ต.ค. 2569 - 30 ก.ย. 2570) ========================
  {
    fiscal_year_be: 2570,
    code: 'FDA-70-01',
    name: 'แผนพัฒนาสถานที่ผลิต กลุ่มผู้ผลิตชุมชน กลุ่ม OTOP และกลุ่มวิสาหกิจชุมชน จ.นนทบุรี',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี ปี 2570',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ค่อยๆ ตัดงบไป',
    planned_budget: 28000,
    allocated_budget: 28000,
    allocation_status: 'allocated',
    installment1_amount: 28000,
    is_recurring: true,
    notes: 'ค่อยๆ ตัดงบไป',
    transactions: [
      {
        description: 'ค่าวิเคราะห์ ลอดช่อง',
        committed_amount: 5900,
        disbursement_doc: 'นบ 0033.06/7627 ลงวันที่ 9 พย 2569',
        tx_date: '2026-11-09',
        month_label: 'พ.ย. 69',
        disbursed_amount: 5900,
        status: 'disbursed',
      },
    ],
  },
  {
    fiscal_year_be: 2570,
    code: 'FDA-70-02',
    name: 'ค่าเบี้ยเลี้ยงงาน Pre-Post / ร้องเรียน และค่าตรวจวิเคราะห์ (คบส. จ.นนทบุรี)',
    plan_group: 'แผนงานคบส.จังหวัดนนทบุรี ปี 2570',
    agency: 'สำนักงานคณะกรรมการอาหารและยา',
    fund_source: 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559',
    deduction_mode: 'ตัดที่แผน',
    planned_budget: 426200,
    allocated_budget: 426200,
    allocation_status: 'allocated',
    installment1_amount: 426200,
    is_recurring: true,
    notes: 'งบ อย. (ตัดที่แผน)',
    transactions: [
      {
        description: 'ค่าเบี้ยเลี้ยง Pre อนุญาต ในเวลา (พ.ย. 69)',
        committed_amount: 6120,
        disbursement_doc: 'นบ 0033.06/4963 ลงวันที่ 14 พย 2569',
        tx_date: '2026-11-14',
        month_label: 'พ.ย. 69',
        disbursed_amount: 6120,
        status: 'disbursed',
      },
      {
        description: 'ค่าเบี้ยเลี้ยง ร้องเรียน ในเวลา (ต.ค. 69)',
        committed_amount: 5520,
        disbursement_doc: 'นบ 0033.06/7785 ลงวันที่ 16 พย 2569',
        tx_date: '2026-11-16',
        month_label: 'พ.ย. 69',
        disbursed_amount: 5520,
        status: 'disbursed',
      },
      {
        description: 'ค่าเบี้ยเลี้ยง Post สพ ในเวลา (พ.ย. 69)',
        committed_amount: 4200,
        disbursement_doc: 'นบ 0033.06/7816 ลงวันที่ 18 พย 2569',
        tx_date: '2026-11-18',
        month_label: 'พ.ย. 69',
        disbursed_amount: 4200,
        status: 'disbursed',
      },
      {
        description: 'ค่าเบี้ยเลี้ยง Post วอ ในเวลา (พ.ย. 69)',
        committed_amount: 960,
        disbursement_doc: 'นบ 0033.06/7847 ลงวันที่ 20 พย 2569',
        tx_date: '2026-11-20',
        month_label: 'พ.ย. 69',
        disbursed_amount: 960,
        status: 'disbursed',
      },
      {
        description: 'ค่าวิเคราะห์ น้ำ ร้องเรียน (พ.ย. 69)',
        committed_amount: 4500,
        disbursement_doc: 'นบ 0033.06/7836 ลงวันที่ 23 พย 2569',
        tx_date: '2026-11-23',
        month_label: 'พ.ย. 69',
        disbursed_amount: 4500,
        status: 'disbursed',
      },
    ],
  },
];

export function seedDatabaseIfEmpty(): void {
  const existing = db.prepare('SELECT COUNT(*) as cnt FROM fiscal_years').get() as { cnt: number };
  if (existing.cnt > 0) return;

  const now = new Date().toISOString();

  const insertFy = db.prepare(`
    INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const yearBe of [2569, 2570]) {
    const { startDate, endDate } = fiscalYearDates(yearBe);
    insertFy.run(
      yearBe,
      startDate,
      endDate,
      'active',
      yearBe === 2569
        ? 'นำเข้าข้อมูลตั้งต้นจากไฟล์ Excel บัญชีคุมยอดงบประมาณ ปี 2569 (15 โครงการ)'
        : 'ปีงบประมาณปัจจุบัน — นำเข้าข้อมูลตั้งต้นจากไฟล์ Excel ปี 2570 (2 โครงการ)',
      now
    );
  }

  const insertProject = db.prepare(`
    INSERT INTO projects (
      fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode,
      planned_budget, allocated_budget, allocation_status, allocation_note,
      installment1_amount, installment1_doc, installment2_amount, installment2_doc,
      installment3_amount, installment3_doc, close_date, alert_days_before,
      project_status, closed_at, is_recurring, parent_project_id, carryover_type,
      notes, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertSub = db.prepare(`
    INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertTx = db.prepare(`
    INSERT INTO transactions (
      project_id, sub_allocation_id, seq_no, approval_doc, description,
      committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount,
      status, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertRev = db.prepare(`
    INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  let sortIdx = 1;
  for (const p of SEED_PROJECTS) {
    const { endDate } = fiscalYearDates(p.fiscal_year_be);
    const res = insertProject.run(
      p.fiscal_year_be,
      p.code || '',
      p.name,
      p.plan_group || '',
      p.agency,
      p.fund_source,
      p.deduction_mode || 'ตัดเอง',
      p.planned_budget ?? p.allocated_budget,
      p.allocated_budget,
      p.allocation_status || 'allocated',
      p.allocation_note || '',
      p.installment1_amount ?? p.allocated_budget,
      p.installment1_doc || '',
      p.installment2_amount ?? 0,
      p.installment2_doc || '',
      p.installment3_amount ?? 0,
      p.installment3_doc || '',
      endDate,
      null,
      'active',
      null,
      p.is_recurring === false ? 0 : 1,
      null,
      'new',
      p.notes || '',
      sortIdx++,
      now,
      now
    );

    const projectId = Number(res.lastInsertRowid);

    insertRev.run(
      projectId,
      'นำเข้าตั้งต้นจาก Excel',
      0,
      p.allocated_budget,
      `ตั้งยอดงบประมาณที่ได้รับจัดสรร ${p.allocated_budget.toLocaleString('th-TH')} บาท (${p.allocation_status === 'pending' ? 'รอจัดสรรจริง' : 'ได้รับจัดสรรแล้ว'})`,
      now
    );

    const subMap = new Map<string, number>();
    if (p.sub_allocations) {
      let subOrder = 1;
      for (const s of p.sub_allocations) {
        const subRes = insertSub.run(projectId, s.name, s.allocated_amount, s.notes || '', subOrder++);
        subMap.set(s.name, Number(subRes.lastInsertRowid));
      }
    }

    let seq = 1;
    for (const tx of p.transactions) {
      const subId = tx.sub_unit ? subMap.get(tx.sub_unit) ?? null : null;
      insertTx.run(
        projectId,
        subId,
        seq++,
        tx.approval_doc || '',
        tx.description,
        tx.committed_amount,
        tx.disbursement_doc || '',
        tx.tx_date || '',
        tx.month_label || '',
        tx.disbursed_amount,
        tx.status,
        tx.notes || '',
        now,
        now
      );
    }
  }
}
