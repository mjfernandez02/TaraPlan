-- A payment may be recorded as paid into the shared fund without naming an
-- individual recipient. Such entries remain visible in the payment ledger but
-- do not affect person-to-person settlement suggestions.
ALTER TABLE plan_payments
  ALTER COLUMN recipient_id DROP NOT NULL;
