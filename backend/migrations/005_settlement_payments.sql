-- Add explicit expense payers and reimbursement records without rewriting the
-- existing contribution or proof-photo tables.
ALTER TABLE plan_costs ADD COLUMN paid_by_id uuid;
ALTER TABLE plan_costs
  ADD CONSTRAINT plan_costs_paid_by_fk
  FOREIGN KEY (plan_id, paid_by_id)
  REFERENCES plan_members(plan_id, user_id)
  ON DELETE SET NULL (paid_by_id);

CREATE TABLE plan_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  payer_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'unmarked'
    CHECK (status IN ('unmarked', 'marked_paid')),
  verified_at timestamptz,
  verified_by uuid REFERENCES app_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (plan_id, payer_id)
    REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id, recipient_id)
    REFERENCES plan_members(plan_id, user_id) ON DELETE CASCADE,
  CHECK (payer_id <> recipient_id),
  CHECK ((verified_at IS NULL) = (verified_by IS NULL))
);

CREATE TABLE plan_payment_proofs (
  payment_id uuid PRIMARY KEY REFERENCES plan_payments(id) ON DELETE CASCADE,
  original_name text NOT NULL CHECK (char_length(original_name) <= 120),
  content_type text NOT NULL CHECK (content_type IN ('image/png', 'image/jpeg', 'image/webp')),
  byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 2097152),
  image_data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
