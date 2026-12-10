import { formatDate } from "../api";
import type { Plan } from "../planTypes";

type Props = {
  heading: string;
  loading: boolean;
  plans: Plan[];
  onNewPlan: () => void;
  onOpenPlan: (plan: Plan) => void;
};

export default function PlansPage({
  heading,
  loading,
  plans,
  onNewPlan,
  onOpenPlan,
}: Props) {
  return (
    <>
      <div className="page-title">
        <div>
          <span className="eyebrow">YOUR PEOPLE, YOUR PLANS</span>
          <h1>{heading}</h1>
          <p>Little get-togethers, thought through together.</p>
        </div>
        <button className="button primary" onClick={onNewPlan}>
          ＋ New plan
        </button>
      </div>
      {loading && !plans.length ? (
        <div className="empty-panel">Loading your plans…</div>
      ) : plans.length ? (
        <div className="plan-grid">
          {plans.map((plan) => (
            <button
              className="plan-card"
              key={plan.id}
              onClick={() => onOpenPlan(plan)}
            >
              <span className="plan-spark">✳</span>
              <span className="eyebrow">
                {plan.finalizedAt
                  ? "EVENT FINALIZED"
                  : plan.dateMode === "fixed"
                    ? "DATE SET"
                    : "FINDING A DATE"}
              </span>
              <h2>{plan.title}</h2>
              <p>
                {plan.note || "A little space for the details to take shape."}
              </p>
              <div className="plan-card-bottom">
                <span>
                  {plan.finalizedAt
                    ? plan.finalDate
                      ? formatDate(plan.finalDate)
                      : "Date confirmed"
                    : plan.dateMode === "fixed"
                      ? formatDate(plan.fixedDate!)
                      : `${plan.dates.length} date options`}
                </span>
                <span>
                  {plan.joinedCount}{" "}
                  {plan.joinedCount === 1 ? "person" : "people"} <b>→</b>
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="empty-panel">
          <span className="empty-doodle">✳</span>
          <h2>Nothing on the calendar yet.</h2>
          <p>Start with an idea. Your friends can help shape the rest.</p>
          <button className="button primary" onClick={onNewPlan}>
            Create your first plan <span>→</span>
          </button>
        </div>
      )}
    </>
  );
}
