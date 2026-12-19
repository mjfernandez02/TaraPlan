import { useState } from "react";
import type { Plan, PlanNeed, PlanCost, Contribution } from "../planTypes";
import InfoHint from "./InfoHint";
type Props = {
  plan: Plan;
  userId: string;
  busy: boolean;
  php: (amount: number) => string;
  memberCount: number;
  progress: number;
  onVerifyPayment: (item: Contribution, verified: boolean) => void;
  mayManage: (creatorId: string) => boolean;
  openNeed: (
    dialog: "need-add" | "need-edit" | "need-delete",
    item?: PlanNeed,
  ) => void;
  openCost: (
    dialog: "cost-add" | "cost-edit" | "cost-delete",
    item?: PlanCost,
  ) => void;
  openPayment: (item: Contribution) => void;
  openAddContribution: () => void;
  viewProof: (item: Contribution) => void;
};
export default function EventSections({
  plan,
  userId,
  busy,
  php,
  memberCount,
  progress,
  onVerifyPayment,
  mayManage,
  openNeed,
  openCost,
  openPayment,
  openAddContribution,
  viewProof,
}: Props) {
  const [paymentFilter, setPaymentFilter] = useState<"all" | "paid" | "unpaid" | "verified" | "unverified">("all");
  const payments = plan.payments ?? [];
  const paymentFilters = [
    ["all", `All (${payments.length})`],
    ["paid", `Paid (${payments.filter((payment) => payment.status === "marked_paid").length})`],
    ["unpaid", `Not paid (${payments.filter((payment) => payment.status === "unmarked").length})`],
    ["verified", `Verified (${payments.filter((payment) => Boolean(payment.verifiedAt)).length})`],
    ["unverified", `Not verified (${payments.filter((payment) => !payment.verifiedAt).length})`],
  ] as const;
  const selectedPaymentFilter = paymentFilters.find(([value]) => value === paymentFilter)?.[1].replace(/ \(\d+\)$/, "") ?? "All";
  const visiblePayments = payments.filter((payment) =>
    paymentFilter === "all" ||
    (paymentFilter === "paid" && payment.status === "marked_paid") ||
    (paymentFilter === "unpaid" && payment.status === "unmarked") ||
    (paymentFilter === "verified" && Boolean(payment.verifiedAt)) ||
    (paymentFilter === "unverified" && !payment.verifiedAt),
  );
  return (
    <>
      {plan.settlement.suggestedTransfers.length > 0 && (
        <section className="settlement-summary">
          <div>
            <span className="eyebrow">SUGGESTED REIMBURSEMENTS</span>
            <h2>Who should pay whom?</h2>
            <p>Paid costs are split evenly. Only payments checked by the planner count toward balances.</p>
          </div>
          <ul>
            {plan.settlement.suggestedTransfers.map((transfer) => {
              const payer = plan.members.find((member) => member.id === transfer.payerId);
              const recipient = plan.members.find((member) => member.id === transfer.recipientId);
              const waitingForReview = payments.some((payment) =>
                payment.payerId === transfer.payerId &&
                payment.recipientId === transfer.recipientId &&
                payment.status === "marked_paid" &&
                !payment.verifiedAt,
              );
              return (
                <li key={`${transfer.payerId}-${transfer.recipientId}`}>
                  <strong>{payer?.displayName ?? "Member"}</strong>
                  <span>pays</span>
                  <strong>{recipient?.displayName ?? "Member"}</strong>
                  <b>{php(transfer.amount)}</b>
                  {waitingForReview && <small>Payment reported; awaiting planner check</small>}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      <section className="event-section">
        <div className="event-section-heading">
          <div>
            <span className="eyebrow">01 / GET READY</span>
            <h2>
              What should we bring or take care of?{" "}
              <InfoHint>
                Add checklist items, assign a person, and update each item's
                status.
              </InfoHint>
            </h2>
          </div>
          <button
            className="button outline"
            onClick={() => openNeed("need-add")}
          >
            ＋ Add a checklist item
          </button>
        </div>
        {plan.needs.length ? (
          <div className="event-list">
            {plan.needs.map((item) => (
              <article className="event-row" key={item.id}>
                <div className="event-row-main">
                  <strong>{item.title}</strong>
                  {item.details && <p>{item.details}</p>}
                  <small>
                    {item.responsibleName
                      ? `For ${item.responsibleName}`
                      : `Added by ${item.createdByName}`}
                  </small>
                </div>
                <span className={`status-pill status-${item.status}`}>
                  {item.status === "offered"
                    ? "Offered"
                    : item.status === "covered"
                      ? "Covered"
                      : "Needed"}
                </span>
                {mayManage(item.createdById) && (
                  <div className="row-actions">
                    <button onClick={() => openNeed("need-edit", item)}>
                      Edit
                    </button>
                    <button
                      className="delete-link"
                      onClick={() => openNeed("need-delete", item)}
                    >
                      Delete
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="event-empty">
            <strong>Nothing on the checklist yet.</strong>
          </div>
        )}
      </section>

      <section className="event-section">
        <div className="event-section-heading">
          <div>
            <span className="eyebrow">02 / SHARED COSTS</span>
            <h2>
              What needs to be paid?{" "}
              <InfoHint>
                Every shared cost is included in the even split as soon as it
                is added. Choose who covered it. The planner reviews payment
                proof; TaraPlan never moves money.
              </InfoHint>
            </h2>
          </div>
          <button
            className="button outline"
            onClick={() => openCost("cost-add")}
          >
            ＋ Add a cost
          </button>
        </div>
        {plan.costs.length ? (
          <div className="cost-table">
            <div className="cost-table-head">
              <span>WHAT FOR</span>
              <span>AMOUNT</span>
              <span />
            </div>
            {plan.costs.map((item) => (
              <div className="cost-row" key={item.id}>
                <strong>
                  {item.title}
                  <small>Added by {item.createdByName}</small>
                </strong>
                <b>{php(item.amount)}</b>
                {mayManage(item.createdById) ? (
                  <div className="row-actions">
                    <button onClick={() => openCost("cost-edit", item)}>
                      Edit
                    </button>
                    <button
                      className="delete-link"
                      onClick={() => openCost("cost-delete", item)}
                    >
                      Delete
                    </button>
                  </div>
                ) : (
                  <span aria-hidden="true" />
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="event-empty">
            <strong>No shared costs added.</strong>
          </div>
        )}
      </section>

      <section className="budget-panel">
        <div className="budget-summary">
          <div>
            <span className="eyebrow">SETTLEMENT OVERVIEW</span>
            <h2>{php(plan.settlement.paidCostTotal)} <small>paid expenses to split</small></h2>
            <p>
              {memberCount} {memberCount === 1 ? "member" : "members"} · equal share {php(memberCount ? plan.settlement.paidCostTotal / memberCount : 0)} each
            </p>
          </div>
          <div className="progress-copy">
            <button className="button outline" onClick={openAddContribution}>
              + Record a payment
            </button>
            <strong>{progress}%</strong>
            <span>of paid expenses reimbursed and verified by the planner</span>
          </div>
        </div>
        <div className="budget-track"><div style={{ width: `${progress}%` }} /></div>
        {plan.contributions.length > 0 && (
          <p className="settlement-legacy-note">
            Earlier contribution entries are preserved, but don’t affect these
            balances because they didn’t record who received each payment.
          </p>
        )}

        <div className="settlement-balances">
          <h3>Each member’s balance</h3>
          <ul>
            {plan.settlement.balances.map(({ userId: memberId, amount }) => {
              const member = plan.members.find((entry) => entry.id === memberId);
              return (
                <li key={memberId}>
                  <span>{member?.displayName ?? "Member"}</span>
                  <strong>{amount > 0 ? `Should receive ${php(amount)}` : amount < 0 ? `Owes ${php(-amount)}` : "Settled"}</strong>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="payment-toolbar">
          <h3>Recorded reimbursements</h3>
          <details className="payment-filter-dropdown">
            <summary aria-label={`Filter payments: ${selectedPaymentFilter}`}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <path d="M3 4h14l-5.5 6.2v4.5l-3 1.5v-6L3 4Z" />
              </svg>
              <span>Filter</span>
              <span className="payment-filter-current">{selectedPaymentFilter}</span>
            </summary>
            <div className="payment-filter-menu" role="group" aria-label="Filter payments">
              {paymentFilters.map(([value, label]) => (
                <button
                  key={value}
                  className={paymentFilter === value ? "active" : ""}
                  aria-pressed={paymentFilter === value}
                  onClick={(event) => {
                    setPaymentFilter(value);
                    event.currentTarget.closest("details")?.removeAttribute("open");
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </details>
        </div>
        <div className="contribution-list payment-list">
          <div className="contribution-heading">
            <span>PAID BY</span><span>PAID TO</span><span>AMOUNT</span><span>STATUS</span><span>PROOF</span><span>PLANNER CHECK</span><span />
          </div>
          {visiblePayments.length === 0 ? (
            <div className="event-empty contribution-empty">
              <strong>{payments.length ? "No payments match this filter." : "No reimbursements recorded yet."}</strong>
            </div>
          ) : visiblePayments.map((item) => (
            <div className="contribution-row payment-row" key={item.id}>
              <strong>{item.payerName}{item.payerId === userId ? " (you)" : ""}</strong>
              <span>{item.recipientName}</span>
              <b>{php(item.amount)}</b>
              <span className={`payment-status-icon ${item.status}`} role="img" aria-label={item.status === "marked_paid" ? "Paid" : "Not paid"} title={item.status === "marked_paid" ? "Paid" : "Not paid"}>
                {item.status === "marked_paid" ? "✓" : "○"}
              </span>
              <span>
                {item.proofImageName ? <button className="proof-link" disabled={busy} onClick={() => void viewProof(item)}>View proof</button> : <small>No proof</small>}
              </span>
              {userId === plan.ownerId ? (
                <label className="payment-verify-control">
                  <input
                    type="checkbox"
                    checked={Boolean(item.verifiedAt)}
                    disabled={busy || item.status !== "marked_paid" || !item.proofImageName}
                    onChange={(event) => onVerifyPayment(item, event.target.checked)}
                    aria-label={`Planner verification for payment from ${item.payerName} to ${item.recipientName}`}
                  />
                  <span>{item.verifiedAt ? "Verified" : item.proofImageName ? "Check proof" : "Proof needed"}</span>
                </label>
              ) : (
                <small>{item.verifiedAt ? "Verified by planner" : "Awaiting planner check"}</small>
              )}
              <span>
                {(item.payerId === userId || userId === plan.ownerId) && (
                  <button className="row-edit" onClick={() => openPayment(item)}>Edit</button>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
