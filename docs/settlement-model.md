# TaraPlan reimbursement model

TaraPlan records group planning and reimbursement updates. It does not collect,
transfer, or independently verify money.

## Expense split

- A cost marked **Paid** must identify the member who actually paid it.
- Only paid costs are included in settlement balances. Planned costs remain in
  the budget estimate and do not create a debt.
- The sum of paid costs is split equally among the members currently in the plan.
- If the amount does not divide evenly to the cent, remaining cents go to the
  earliest joined members in order.
- A member who paid more than their equal share is owed the difference. A member
  who paid less owes the difference.

## Reimbursements and proof

- A payment record identifies the payer, recipient, amount, and whether the payer
  marked it paid.
- A reported payment changes settlement balances only after the planner checks
  its proof. Editing a payment or replacing/removing its proof clears that check.
- Only the plan owner can verify or unverify a payment. The payer can report and
  update their own payment; the planner can manage payments for group members.
- Suggested transfers are calculated from current balances. TaraPlan displays
  suggestions; members arrange payment outside the app.
- Proof photos are visible to signed-in members of that plan and are stored in
  Postgres. They are removed when the payment or plan is deleted. There is no
  automatic expiry.

## Existing records

Migration `005_settlement_payments.sql` adds payer and payment tables while
leaving the previous contribution and proof-photo tables intact. Existing costs
marked paid have no recorded payer, so they are excluded from settlement until
the planner edits them and selects who paid. Previous contribution entries stay
available in the legacy data and are not treated as reimbursements because their
recipient was never recorded.
