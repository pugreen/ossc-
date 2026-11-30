-- Seed all 17 Excel budget control sheets (FY 2569 & FY 2570) if database is empty

DO $$
DECLARE
  v_pid INTEGER;
  v_sub1 INTEGER;
  v_sub2 INTEGER;
BEGIN
  IF EXISTS (SELECT 1 FROM fiscal_years) THEN
    RETURN;
  END IF;

  INSERT INTO fiscal_years (year_be, start_date, end_date, status, notes) VALUES
    (2569, '2025-10-01', '2026-09-30', 'active', 'นำเข้าข้อมูลตั้งต้นจากไฟล์ Excel บัญชีคุมยอดงบประมาณ ปี 2569 (15 โครงการ)'),
    (2570, '2026-10-01', '2027-09-30', 'active', 'ปีงบประมาณปัจจุบัน — นำเข้าข้อมูลตั้งต้นจากไฟล์ Excel ปี 2570 (2 โครงการ)');

  -- 1. FY 2569: แม่แห่งแผ่นดิน (อสม.)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-01', 'แผนงาน คุ้มครอง สืบสานปณิธาน แม่แห่งแผ่นดิน (อสม.)', 'แผนงานคุ้มครองผู้บริโภคฯ ปี 2569', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดเอง', 60000, 60000, 'allocated', 60000, '2026-09-30', 'สถานะจัดสรร: OK', 1)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 60000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 60,000 บาท (ได้รับจัดสรรแล้ว)');

  -- 2. FY 2569: ตรวจประเมินสปา สบส.
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'DHSS-69-01', 'สนับสนุนภารกิจให้ สสจ. ตรวจประเมินสปา', 'แผนงาน สบส. ปี 2569', 'กรมสนับสนุนบริการสุขภาพ (สบส.)', 'งบประมาณ สบส.', 'ตัดเอง', 15600, 15600, 'allocated', 15600, '2026-09-30', 'สถานะจัดสรร: OK', 2)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 15600, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 15,600 บาท (ได้รับจัดสรรแล้ว)');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, tx_date, month_label, disbursed_amount, status)
  VALUES (v_pid, 1, 'ประชุมเปรียบเทียบคดี 8 เม.ย. 69', 10000, '2026-04-08', 'เม.ย. 69', 10000, 'disbursed');

  -- 3. FY 2569: โครงการ RDU
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-02', 'โครงการ RDU (การใช้ยาอย่างสมเหตุผล)', 'แผนงานคุ้มครองผู้บริโภคฯ ปี 2569', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดเอง', 77000, 77000, 'allocated', 77000, '2026-09-30', 'มีรายการก่อหนี้ผูกพันแล้ว รอดำเนินการเบิกจ่าย', 3)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 77000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 77,000 บาท (ได้รับจัดสรรแล้ว)');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursed_amount, status, notes) VALUES
    (v_pid, 1, 'โครงการ RDU จ.นนทบุรี', 37000, 0, 'committed', 'รอเบิกจ่าย'),
    (v_pid, 2, 'โครงการ RDU อ.ปากเกร็ด', 40000, 0, 'committed', 'รอเบิกจ่าย');

  -- 4. FY 2569: น้ำแข็ง OK (133,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-03', 'โครงการพัฒนาสถานที่จำหน่ายเครื่องดื่มสู่มาตรฐาน น้ำแข็ง OK จ.นนทบุรี (งบจัดงาน/ป้าย)', 'โครงการน้ำแข็ง OK ปีงบประมาณ พ.ศ. 2568-2569', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 133000, 133000, 'allocated', 133000, '2026-09-30', 'ค่อยๆ ตัดงบไป', 4)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 133000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 133,000 บาท (ได้รับจัดสรรแล้ว)');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, 1, 'ค่าป้าย backdrop มอบป้ายน้ำแข็ง OK เดอะมอลล์', 12000, 'นบ 0033.06/1015 ลงวันที่ 18 กพ 2569', '2026-02-18', 'ก.พ. 69', 12000, 'disbursed'),
    (v_pid, 2, 'ค่าป้าย backdrop งานที่ปัญญาภิวัฒน์', 19900, 'นบ 0033.06/3938 ลงวันที่ 9 กค 2569', '2026-07-09', 'ก.ค. 69', 19900, 'disbursed');

  -- 5. FY 2569: ประชุมเปรียบเทียบคดี สบส. (รอจัดสรร 51,300)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, allocation_note, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'DHSS-69-02', 'แผนงานประชุมเปรียบเทียบคดี / ประชุมอนุกรรมการสถานพยาบาล', 'งบประมาณ (ตัดที่แผน)', 'กรมสนับสนุนบริการสุขภาพ (สบส.)', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 51300, 51300, 'pending', 'รอจัดสรรจริง ยังไม่ได้เงิน ณ 6 พ.ค. 69', 0, '2026-09-30', 'งบประมาณ (ตัดที่แผน) / ตัดเอง', 5)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 51300, 'ตั้งยอดงบประมาณ 51,300 บาท (รอจัดสรรจริง)');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursed_amount, status, notes)
  VALUES (v_pid, 1, 'สำรองจ่าย/ก่อหนี้ค่าประชุมเปรียบเทียบคดี', 10000, 0, 'committed', 'รอรับจัดสรรเงินจริงก่อนเบิกจ่าย');

  -- 6. FY 2569: แผนงาน คบส. จัดสรรย่อย สสอ. (100,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-04', 'แผนงาน คบส. จังหวัดนนทบุรี ปี 2569 (จัดสรรย่อยระดับอำเภอ/สสอ.)', 'แผนงานคบส.จังหวัดนนทบุรี ปี 2569', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 100000, 100000, 'allocated', 100000, '2026-09-30', 'งบ อย. (ตัดที่แผน) — มีวงเงินย่อยแยกตาม สสอ.', 6)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 100000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 100,000 บาท (มีวงเงินย่อย สสอ.บางใหญ่ / สสอ.ปากเกร็ด)');
  INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order) VALUES (v_pid, 'สสอ.บางใหญ่', 24560, 'วงเงินโครงการย่อย สสอ.บางใหญ่', 1) RETURNING id INTO v_sub1;
  INSERT INTO sub_allocations (project_id, name, allocated_amount, notes, sort_order) VALUES (v_pid, 'สสอ.ปากเกร็ด', 15520, 'วงเงินโครงการย่อย สสอ.ปากเกร็ด', 2) RETURNING id INTO v_sub2;
  INSERT INTO transactions (project_id, sub_allocation_id, seq_no, description, committed_amount, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, v_sub1, 1, 'โครงการ สสอ.บางใหญ่', 2732.4, '2026-03-15', 'มี.ค. 69', 2732.4, 'disbursed'),
    (v_pid, v_sub2, 2, 'โครงการ สสอ.ปากเกร็ด ค่าเบี้ยเลี้ยง', 4080, '2026-09-10', 'ก.ย. 69', 4080, 'disbursed'),
    (v_pid, v_sub2, 3, 'โครงการ สสอ.ปากเกร็ด อาหารว่าง/เครื่องดื่ม', 9520, '2026-09-12', 'ก.ย. 69', 9520, 'disbursed'),
    (v_pid, v_sub1, 4, 'โครงการ สสอ.บางใหญ่ (งวดที่ 2)', 15000, '2026-09-20', 'ก.ย. 69', 15000, 'disbursed');

  -- 7. FY 2569: โครงการ อย. น้อย (125,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-05', 'โครงการ อย. น้อย (งบจัดสรร 125,000 บาท)', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 125000, 125000, 'allocated', 125000, '2026-09-30', 'ค่อยๆ ตัดงบไป (งบ อย. ตัดที่แผน)', 7)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 125000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 125,000 บาท (ได้รับจัดสรรแล้ว)');

  -- 8. FY 2569: ความปลอดภัยน้ำแข็งสถานที่ผลิต (250,950 / แผน 280,029)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, allocation_note, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-06', 'โครงการพัฒนาความปลอดภัยของน้ำแข็งในสถานที่ผลิตและสถานที่ค้าส่งน้ำแข็งต้นแบบสู่มาตรฐาน', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 280029, 250950, 'allocated', 'ยอดโครงการ 250,950 บาท / ยอดในแผน 280,029 บาท', 250950, '2026-09-30', 'งบ อย. (ตัดที่แผน)', 8)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 250950, 'ตั้งยอดโครงการ 250,950 บาท (ยอดในแผน 280,029 บาท)');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, 1, 'ค่าตรวจวิเคราะห์ น้ำแข็ง', 24700, 'นบ 0033.06/664 ลงวันที่ 3 กพ 2569', '2026-02-03', 'ก.พ. 69', 24700, 'disbursed'),
    (v_pid, 2, 'ค่าตรวจวิเคราะห์ น้ำแข็ง', 9500, 'นบ 0033.06/921 ลงวันที่ 12 กพ 2569', '2026-02-12', 'ก.พ. 69', 9500, 'disbursed'),
    (v_pid, 3, 'จัดอบรม น้ำแข็ง แลปกิ้ง', 1435, 'นบ 0033.06/4997 ลงวันที่ 17 พย 2568', '2025-11-17', 'พ.ย. 68', 1435, 'disbursed'),
    (v_pid, 4, 'ซื้อชุดตรวจ วันอบรม', 8529, 'นบ 0033.06/4836 ลงวันที่ 6 พย 2568', '2025-11-06', 'พ.ย. 68', 8529, 'disbursed'),
    (v_pid, 5, 'ซื้อชุดตรวจ ในโครงการ', 149971.2, 'นบ 0033.06/5406 ลงวันที่ 2 ธค 2568', '2025-12-02', 'ธ.ค. 68', 149971.2, 'disbursed'),
    (v_pid, 6, 'ค่าตรวจวิเคราะห์ น้ำแข็ง', 400, 'นบ 0033.06/1857 ลงวันที่ 31 มีค 2569', '2026-03-31', 'มี.ค. 69', 400, 'disbursed'),
    (v_pid, 7, 'ค่าตรวจวิเคราะห์ น้ำแข็ง', 1900, 'นบ 0033.06/1857 ลงวันที่ 31 มีค 2569', '2026-03-31', 'มี.ค. 69', 1900, 'disbursed'),
    (v_pid, 8, 'ค่าตรวจวิเคราะห์ น้ำแข็ง', 15200, 'นบ 0033.06/3229 ลงวันที่ 12 มิย 2569', '2026-06-12', 'มิ.ย. 69', 15200, 'disbursed'),
    (v_pid, 9, 'ค่าป้ายตามโครงการ', 25900, 'นบ 0033.06/3283 ลงวันที่ 15 มิย 2569', '2026-06-15', 'มิ.ย. 69', 25900, 'disbursed');

  -- 9. FY 2569: น้ำดื่ม OK (205,750 / แผน 209,800)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, allocation_note, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-07', 'โครงการพัฒนาความปลอดภัยของน้ำดื่มในสถานที่ผลิตต้นแบบสู่มาตรฐาน “น้ำดื่ม OK” จ.นนทบุรี', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 209800, 205750, 'allocated', 'ยอดโครงการ 205,750 บาท / ยอดในแผน 209,800 บาท', 205750, '2026-09-30', 'ค่อยๆ ตัดงบไป (คำนวณยอดคงเหลือจากยอดโครงการ 205,750 บาท)', 9)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 205750, 'ตั้งยอดโครงการ 205,750 บาท (ยอดในแผน 209,800 บาท)');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status, notes) VALUES
    (v_pid, 1, 'ค่าตรวจวิเคราะห์ น้ำดื่ม', 10800, 'นบ 0033.06/4983 ลงวันที่ 17 พย 2568', '2025-11-17', 'พ.ย. 68', 10800, 'disbursed', ''),
    (v_pid, 2, 'ค่าถุงซิปปราศจากเชื้อ', 600, 'นบ 0033.06/....... ลงวันที่ ...... เมย 2569', '2026-04-15', 'เม.ย. 69', 600, 'disbursed', ''),
    (v_pid, 3, 'ค่าซื้อชุดตรวจ รอขออนุมัติเบิกจากก้อง', 54612.8, 'นบ 0033.06/........ (รอเลขพี่ก้อง)', '2026-06-01', 'มิ.ย. 69', 54612.8, 'disbursed', 'รอลงเลขที่หนังสือพี่ก้อง'),
    (v_pid, 4, 'ค่าอาหารว่างและเครื่องดื่ม', 700, 'นบ 0033.06/4943 ลงวันที่ 28 สค 2569', '2026-08-28', 'ส.ค. 69', 700, 'disbursed', '');

  -- 10. FY 2569: น้ำแข็ง OK งบหลัก (468,550)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-08', 'โครงการพัฒนาสถานที่จำหน่ายเครื่องดื่มสู่มาตรฐาน น้ำแข็ง OK จ.นนทบุรี (งบหลัก 468,550)', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 468550, 468550, 'allocated', 468550, '2026-09-30', 'ค่อยๆ ตัดงบไป', 10)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 468550, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 468,550 บาท');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, 1, 'ค่าซื้อแอลกอฮอล์', 1749.45, 'นบ 0033.06/3118 ลงวันที่ 20 พย 2568', '2025-11-20', 'พ.ย. 68', 1749.45, 'disbursed'),
    (v_pid, 2, 'ค่าถุง sterile', 1250, 'นบ 0033.06/5485 ลงวันที่ 4 ธค 2568', '2025-12-04', 'ธ.ค. 68', 1250, 'disbursed'),
    (v_pid, 3, 'ป้าย น้ำแข็ง OK', 25000, 'นบ 0033.06/942 ลงวันที่ 13 กพ 2569', '2026-02-13', 'ก.พ. 69', 25000, 'disbursed'),
    (v_pid, 4, 'ค่าวิเคราะห์ น้ำแข็ง', 13000, 'นบ 0033.06/3563 ลงวันที่ 23 มิย 2569', '2026-06-23', 'มิ.ย. 69', 13000, 'disbursed'),
    (v_pid, 5, 'ค่าวิเคราะห์ น้ำแข็ง', 3600, 'นบ 0033.06/3832 ลงวันที่ 3 กค 2569', '2026-07-03', 'ก.ค. 69', 3600, 'disbursed'),
    (v_pid, 6, 'ค่าวิเคราะห์ น้ำแข็ง', 4200, 'นบ 0033.06/3944 ลงวันที่ 10 กค 2569', '2026-07-10', 'ก.ค. 69', 4200, 'disbursed');

  -- 11. FY 2569: รร. อย. น้อย และ บวร. NCD (160,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-09', 'โครงการพัฒนาศักยภาพ รร. อย. น้อย และเครือข่าย บวร. ห่างไกลโรค NCD', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 160000, 160000, 'allocated', 160000, '2026-09-30', 'มีรายการโล่และเข็มกลัดวางแผนรอจัดซื้อเพิ่ม', 11)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 160000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 160,000 บาท');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status, notes) VALUES
    (v_pid, 1, 'ค่าชุดทดสอบ', 18973.24, 'นบ 0033.06/707 ลงวันที่ 4 กพ 2569', '2026-02-04', 'ก.พ. 69', 18973.24, 'disbursed', ''),
    (v_pid, 2, 'ไม้พันสำลี', 600, 'นบ 0033.06/708 ลงวันที่ 4 กพ 2569', '2026-02-04', 'ก.พ. 69', 600, 'disbursed', ''),
    (v_pid, 3, 'ค่าชุดทดสอบ โคลิฟอร์ม', 41195, 'นบ 0033.06/706 ลงวันที่ 4 กพ 2569', '2026-02-04', 'ก.พ. 69', 41195, 'disbursed', ''),
    (v_pid, 4, 'อบรม ประชุม อย. น้อย', 46930, 'นบ 0033.06/249 ลงวันที่ 14 กพ 2569', '2026-02-14', 'ก.พ. 69', 46930, 'disbursed', ''),
    (v_pid, 5, 'เกียรติบัตร', 4000, 'นบ 0033.06/227 ลงวันที่ 13 มีค 2569', '2026-03-13', 'มี.ค. 69', 4000, 'disbursed', ''),
    (v_pid, 6, 'ตะกร้า', 6600, 'นบ 0033.06/227 ลงวันที่ 13 มีค 2569', '2026-03-13', 'มี.ค. 69', 6600, 'disbursed', ''),
    (v_pid, 7, 'โล่รางวัล (ประมาณการ)', 8000, '', '', '', 0, 'planned', 'รายการประมาณการจากเอกสารคุมยอด'),
    (v_pid, 8, 'เข็มกลัด (ประมาณการ)', 5000, '', '', '', 0, 'planned', 'รายการประมาณการจากเอกสารคุมยอด');

  -- 12. FY 2569: ตรวจวิเคราะห์ผลิตภัณฑ์สุขภาพ (166,300)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-10', 'แผนงานตรวจวิเคราะห์ผลิตภัณฑ์สุขภาพ (คบส. จ.นนทบุรี)', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 166300, 166300, 'allocated', 166300, '2026-09-30', 'งบ อย. (ตัดที่แผน)', 12)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 166300, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 166,300 บาท');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, 1, 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์', 60000, 'นบ 0033.06/969 ลงวันที่ 16 กพ 69', '2026-02-16', 'ก.พ. 69', 60000, 'disbursed'),
    (v_pid, 2, 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์', 13600, 'นบ 0033.06/1332 ลงวันที่ 10 มีค 69', '2026-03-10', 'มี.ค. 69', 13600, 'disbursed'),
    (v_pid, 3, 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์', 4900, 'นบ 0033.06/1514 ลงวันที่ 16 มีค 69', '2026-03-16', 'มี.ค. 69', 4900, 'disbursed'),
    (v_pid, 4, 'ค่าตรวจวิเคราะห์ ผลิตภัณฑ์', 16000, 'นบ 0033.06/1662 ลงวันที่ 20 มีค 69', '2026-03-20', 'มี.ค. 69', 16000, 'disbursed');

  -- 13. FY 2569: Call Center & LINE Official (447,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-11', 'ค่าเช่าระบบ Call Center และค่าบริการ LINE Official', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 447000, 447000, 'allocated', 447000, '2026-09-30', 'โครงการประจำปี ตัดจ่ายค่าบริการรายเดือน', 13)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 447000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 447,000 บาท');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, 1, 'ค่าเช่าระบบ call center', 420000, 'นบ 0033.06/3343 ลงวันที่ 21 สค 2568', '2025-10-01', 'ต.ค. 68', 420000, 'disbursed'),
    (v_pid, 2, 'ค่า line เดือน ต.ค. 68', 1904.6, 'นบ 0033.06/371 ลงวันที่ 7 พย 2568', '2025-11-07', 'พ.ย. 68', 1904.6, 'disbursed'),
    (v_pid, 3, 'ค่า line เดือน พ.ย. 68', 1904.6, 'นบ 0033.06/4868 ลงวันที่ 10 พย 2568', '2025-11-10', 'พ.ย. 68', 1904.6, 'disbursed'),
    (v_pid, 4, 'ค่า line เดือน ธ.ค. 68', 1904.6, 'นบ 0033.06/5465 ลงวันที่ 4 ธค 2568', '2025-12-04', 'ธ.ค. 68', 1904.6, 'disbursed'),
    (v_pid, 5, 'ค่า line เดือน ม.ค. 69', 1904.6, 'นบ 0033.06/208 ลงวันที่ 13 มค 2569', '2026-01-13', 'ม.ค. 69', 1904.6, 'disbursed'),
    (v_pid, 6, 'ค่า line เดือน ก.พ. 69', 1904.6, 'นบ 0033.06/631 ลงวันที่ 2 กพ 2569', '2026-02-02', 'ก.พ. 69', 1904.6, 'disbursed'),
    (v_pid, 7, 'ค่า line premium ID/ปี', 475.08, 'นบ 0033.06/632 ลงวันที่ 2 กพ 2569', '2026-02-02', 'ก.พ. 69', 475.08, 'disbursed'),
    (v_pid, 8, 'ค่า line เดือน มี.ค. 69', 1904.6, 'นบ 0033.06/1234 ลงวันที่ 4 มีค 2569', '2026-03-04', 'มี.ค. 69', 1904.6, 'disbursed'),
    (v_pid, 9, 'ค่า line เดือน เม.ย. 69', 1904.6, 'นบ 0033.06/2090 ลงวันที่ 10 เมย 2569', '2026-04-10', 'เม.ย. 69', 1904.6, 'disbursed'),
    (v_pid, 10, 'ค่า line เดือน พ.ค./มิ.ย./ก.ค. 69', 5713.8, 'นบ 0033.06/3839 ลงวันที่ 3 กค 2569', '2026-07-03', 'ก.ค. 69', 5713.8, 'disbursed'),
    (v_pid, 11, 'ค่า line เดือน ส.ค./ก.ย. 69', 3809.2, 'นบ 0033.06/5073 ลงวันที่ 2 กย 2569', '2026-09-02', 'ก.ย. 69', 3809.2, 'disbursed');

  -- 14. FY 2569: งบดำเนินงาน คบส. (90,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-12', 'งบดำเนินงาน คบส. จังหวัดนนทบุรี (งวดที่ 1 - 90,000 บาท)', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 90000, 90000, 'allocated', 90000, '2026-09-30', 'งบ อย. (ตัดที่แผน)', 14)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 90000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 90,000 บาท');

  -- 15. FY 2569: ค่าวัสดุสำนักงาน ซองจดหมาย หมึกพิมพ์ (150,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2569, 'FDA-69-13', 'ค่าวัสดุสำนักงาน ซองจดหมาย และหมึกพิมพ์ (คบส. จ.นนทบุรี)', 'แผนงานคบส.จังหวัดนนทบุรี', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 150000, 150000, 'allocated', 150000, '2026-09-30', 'งบ อย. (ตัดที่แผน)', 15)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 150000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 150,000 บาท');
  INSERT INTO transactions (project_id, seq_no, approval_doc, description, committed_amount, tx_date, month_label, disbursed_amount, status, notes) VALUES
    (v_pid, 1, 'ที่ นบ 0033.06/165 ลว 12 ตค 66', 'ซื้อซอง จม.', 0, '', '', 0, 'disbursed', 'บันทึกอ้างอิงเอกสารเดิม'),
    (v_pid, 2, 'ที่ นบ 0033.06/151 ลว 16 มค 67', 'ซื้อหมึกพิมพ์', 89024, '2026-01-16', 'ม.ค. 69', 89024, 'disbursed', '');

  -- 16. FY 2570: แผนพัฒนาสถานที่ผลิต OTOP (28,000)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2570, 'FDA-70-01', 'แผนพัฒนาสถานที่ผลิต กลุ่มผู้ผลิตชุมชน กลุ่ม OTOP และกลุ่มวิสาหกิจชุมชน จ.นนทบุรี', 'แผนงานคบส.จังหวัดนนทบุรี ปี 2570', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ค่อยๆ ตัดงบไป', 28000, 28000, 'allocated', 28000, '2027-09-30', 'ค่อยๆ ตัดงบไป', 16)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 28000, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 28,000 บาท');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status)
  VALUES (v_pid, 1, 'ค่าวิเคราะห์ ลอดช่อง', 5900, 'นบ 0033.06/7627 ลงวันที่ 9 พย 2569', '2026-11-09', 'พ.ย. 69', 5900, 'disbursed');

  -- 17. FY 2570: ค่าเบี้ยเลี้ยงงาน Pre-Post / ร้องเรียน (426,200)
  INSERT INTO projects (fiscal_year_be, code, name, plan_group, agency, fund_source, deduction_mode, planned_budget, allocated_budget, allocation_status, installment1_amount, close_date, notes, sort_order)
  VALUES (2570, 'FDA-70-02', 'ค่าเบี้ยเลี้ยงงาน Pre-Post / ร้องเรียน และค่าตรวจวิเคราะห์ (คบส. จ.นนทบุรี)', 'แผนงานคบส.จังหวัดนนทบุรี ปี 2570', 'สำนักงานคณะกรรมการอาหารและยา', 'เงินรายได้ ตาม คำสั่ง คสช.ที่ 77/2559', 'ตัดที่แผน', 426200, 426200, 'allocated', 426200, '2027-09-30', 'งบ อย. (ตัดที่แผน)', 17)
  RETURNING id INTO v_pid;
  INSERT INTO revision_logs (project_id, action, previous_budget, new_budget, detail) VALUES (v_pid, 'นำเข้าตั้งต้นจาก Excel', 0, 426200, 'ตั้งยอดงบประมาณที่ได้รับจัดสรร 426,200 บาท');
  INSERT INTO transactions (project_id, seq_no, description, committed_amount, disbursement_doc, tx_date, month_label, disbursed_amount, status) VALUES
    (v_pid, 1, 'ค่าเบี้ยเลี้ยง Pre อนุญาต ในเวลา (พ.ย. 69)', 6120, 'นบ 0033.06/4963 ลงวันที่ 14 พย 2569', '2026-11-14', 'พ.ย. 69', 6120, 'disbursed'),
    (v_pid, 2, 'ค่าเบี้ยเลี้ยง ร้องเรียน ในเวลา (ต.ค. 69)', 5520, 'นบ 0033.06/7785 ลงวันที่ 16 พย 2569', '2026-11-16', 'พ.ย. 69', 5520, 'disbursed'),
    (v_pid, 3, 'ค่าเบี้ยเลี้ยง Post สพ ในเวลา (พ.ย. 69)', 4200, 'นบ 0033.06/7816 ลงวันที่ 18 พย 2569', '2026-11-18', 'พ.ย. 69', 4200, 'disbursed'),
    (v_pid, 4, 'ค่าเบี้ยเลี้ยง Post วอ ในเวลา (พ.ย. 69)', 960, 'นบ 0033.06/7847 ลงวันที่ 20 พย 2569', '2026-11-20', 'พ.ย. 69', 960, 'disbursed'),
    (v_pid, 5, 'ค่าวิเคราะห์ น้ำ ร้องเรียน (พ.ย. 69)', 4500, 'นบ 0033.06/7836 ลงวันที่ 23 พย 2569', '2026-11-23', 'พ.ย. 69', 4500, 'disbursed');
END $$;
