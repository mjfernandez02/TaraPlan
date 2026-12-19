import type { Plan, PlanNeed, PlanCost, Contribution } from "../planTypes";
import InfoHint from "./InfoHint";
type Props = {
  plan: Plan;
  userId: string;
  busy: boolean;
  php: (amount: number) => string;
  totalCost: number;
  memberCount: number;
  totalContributions: number;
  paidCount: number;
  progress: number;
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
  totalCost,
  memberCount,
  totalContributions,
  paidCount,
  progress,
  mayManage,
  openNeed,
  openCost,
  openPayment,
  openAddContribution,
  viewProof,
}: Props) {
  return (
    <>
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
                Add each cost separately. Add people and their amounts, payment
                status, and proof in Group Contributions below. TaraPlano records
                updates but does not collect, transfer, or verify money.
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
              <span>RESPONSIBLE</span>
              <span>STATUS</span>
              <span />
            </div>
            {plan.costs.map((item) => (
              <div className="cost-row" key={item.id}>
                <strong>
                  {item.title}
                  <small>Added by {item.createdByName}</small>
                </strong>
                <b>{php(item.amount)}</b>
                <span>{item.responsibleName ?? "Unassigned"}</span>
                <span
                  className={`status-pill ${item.status === "paid" ? "cost-paid" : "cost-planned"}`}
                >
                  {item.status === "paid" ? "Paid" : "Planned"}
                </span>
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
            <span className="eyebrow">
              GROUP CONTRIBUTIONS · {paidCount} / {memberCount} MARKED PAID
            </span>
            <h2>
              {php(totalCost)} <small>total planned costs</small>
            </h2>
            <p>
              {php(totalContributions)} assigned across {memberCount}{" "}
              {memberCount === 1 ? "person" : "people"}
            </p>
          </div>
          <div className="progress-copy">
            {plan.members.some(
              (member) =>
                !plan.contributions.some((item) => item.userId === member.id) &&
                (member.id === userId || userId === plan.ownerId),
            ) && (
              <button className="button outline" onClick={openAddContribution}>
                + Add a person
              </button>
            )}
            <strong>{progress}%</strong>
            <span>of total planned costs covered by marked-paid contributions</span>
          </div>
        </div>
        <div className="budget-track">
          <div style={{ width: `${progress}%` }} />
        </div>
        <div className="contribution-list">
          <div className="contribution-heading">
            <span>PERSON</span>
            <span>AMOUNT</span>
            <span>STATUS</span>
            <span>PROOF PHOTO</span>
            <span />
          </div>
          {plan.contributions.length === 0 && (
            <div className="event-empty contribution-empty">
              <strong>No people added yet.</strong>
            </div>
          )}
          {plan.contributions.map((item) => (
            <div className="contribution-row" key={item.userId}>
              <strong>
                {item.displayName}
                {item.userId === userId ? " (you)" : ""}
              </strong>
              <span>{php(item.amount)}</span>
              <span
                className={`status-pill ${item.status === "marked_paid" ? "status-covered" : "status-needed"}`}
              >
                {item.status === "marked_paid"
                  ? "Marked paid"
                  : "Not marked paid"}
              </span>
              <span>
                {item.proofImageName ? (
                  <button
                    className="proof-link"
                    disabled={busy}
                    onClick={() => void viewProof(item)}
                  >
                    View proof
                  </button>
                ) : (
                  <small>No photo added</small>
                )}
              </span>
              <span>
                {(item.userId === userId || userId === plan.ownerId) && (
                  <button
                    className="row-edit"
                    onClick={() => openPayment(item)}
                  >
                    Edit
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
