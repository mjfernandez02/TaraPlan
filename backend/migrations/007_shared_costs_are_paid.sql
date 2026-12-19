-- Shared cost entries now represent expenses that have already been paid.
-- Preserve old rows by assigning unassigned expenses to their creator.
UPDATE plan_costs
   SET paid_by_id = created_by
 WHERE paid_by_id IS NULL;

ALTER TABLE plan_costs
  DROP COLUMN status;
