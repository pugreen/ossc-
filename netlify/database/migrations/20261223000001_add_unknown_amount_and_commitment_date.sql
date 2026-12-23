-- Add "ยังไม่ทราบวงเงิน" (is_unknown_amount) and commitment date (commitment_date) for 30-day disbursement alerts

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS is_unknown_amount BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE transactions
  ADD COLUMN IF NOT EXISTS commitment_date TEXT NOT NULL DEFAULT '';

UPDATE transactions
SET commitment_date = COALESCE(NULLIF(tx_date, ''), to_char(created_at AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD'))
WHERE status = 'committed' AND (commitment_date IS NULL OR commitment_date = '');
