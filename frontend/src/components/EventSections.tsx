import type { Plan, PlanNeed, PlanCost, Contribution } from "../planTypes";
type Props = {
  plan: Plan;
  userId: string;
  busy: boolean;
  php: (amount: number) => string;
  totalCost: number;
  memberCount: number;
  perPerson: number;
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
  viewProof: (item: Contribution) => void;
};
export default function EventSections({
  plan,
  userId,
  busy,
  php,
  totalCost,
  memberCount,
  perPerson,
  paidCount,
  progress,
  mayManage,
  openNeed,
  openCost,
  openPayment,
  viewProof,
}: Props) {
  return (
    <>
      <section className="event-section">
        <div className="event-section-heading">
          <div>
            <span className="eyebrow">01 / GET READY</span>
            <h2>What should we bring or take care of?</h2>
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
            <span>
              Add a need, assign a person, and keep its status up to date.
            </span>
          </div>
        )}
      </section>

      <section className="event-section">
        <div className="event-section-heading">
          <div>
            <span className="eyebrow">02 / SHARED COSTS</span>
            <h2>What needs to be paid?</h2>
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
              <span>PERSON RESPONSIBLE</span>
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
                <span className={`status-pill cost-${item.status}`}>
                  {item.status === "paid" ? "Paid" : "Not paid"}
                </span>
                {mayManage(item.createdById) && (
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
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="event-empty">
            <strong>No shared costs added.</strong>
            <span>
              Add each cost separately and assign someone to handle it.
            </span>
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
              {php(perPerson)} per person · divided among {memberCount}{" "}
              {memberCount === 1 ? "person" : "people"}
            </p>
          </div>
          <div className="progress-copy">
            <strong>{progress}%</strong>
            <span>of the group marked paid</span>
          </div>
        </div>
        <div className="budget-track">
          <div style={{ width: `${progress}%` }} />
        </div>
        <p className="budget-note">
          TaraPlan only records your group’s updates. It does not collect,
          transfer, or verify money.
        </p>
        <div className="contribution-list">
          <div className="contribution-heading">
            <span>PERSON</span>
            <span>SHARE</span>
            <span>STATUS</span>
            <span>PROOF PHOTO</span>
            <span />
          </div>
          {plan.contributions.map((item) => (
            <div className="contribution-row" key={item.userId}>
              <strong>
                {item.displayName}
                {item.userId === userId ? " (you)" : ""}
              </strong>
              <span>{php(perPerson)}</span>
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
                {item.userId === userId && (
                  <button
                    className="row-edit"
                    onClick={() => openPayment(item)}
                  >
                    Update mine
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
