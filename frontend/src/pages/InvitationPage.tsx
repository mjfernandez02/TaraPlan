import { formatDate } from "../api";
import Brand from "../components/Brand";
import Toast from "../components/Toast";
import type { Plan } from "../planTypes";

type Props = {
  plan: Plan | null;
  loading: boolean;
  notice: string;
  onHome: () => void;
  onJoin: () => void;
  onDecline: () => void;
  onOpenPlan: (plan: Plan) => void;
};

export default function InvitationPage({
  plan,
  loading,
  notice,
  onHome,
  onJoin,
  onDecline,
  onOpenPlan,
}: Props) {
  return (
    <main className="invite-screen">
      <Brand onClick={onHome} />
      <section className="invite-card">
        <span className="eyebrow">YOU’RE INVITED</span>
        {loading && !plan ? (
          <h1>Opening your invitation…</h1>
        ) : plan ? (
          <>
            <h1>{plan.title}</h1>
            <p className="invite-by">
              A plan from <strong>{plan.ownerName}</strong>
            </p>
            {plan.note && <p className="invite-note">{plan.note}</p>}
            <div className="invite-facts">
              <div>
                <span>DATE</span>
                <strong>
                  {plan.dateMode === "fixed"
                    ? formatDate(plan.fixedDate!)
                    : `${plan.dates.length} dates to check`}
                </strong>
              </div>
              <div>
                <span>PEOPLE</span>
                <strong>{plan.joinedCount} joined</strong>
              </div>
            </div>
            {plan.dateMode === "poll" && (
              <div className="invite-date-list">
                <span className="eyebrow">DATES IN THE POLL</span>
                {plan.dates.map((date) => (
                  <div key={date}>
                    {formatDate(date)}
                    <span>
                      {plan.availabilityCounts.find(
                        (item) => item.date === date,
                      )?.count ?? 0}{" "}
                      free
                    </span>
                  </div>
                ))}
              </div>
            )}
            {plan.options.length > 0 && (
              <div className="invite-date-list">
                <span className="eyebrow">PLAN IDEAS</span>
                {plan.options.map((option) => (
                  <div className="invite-option" key={option.id}>
                    <span>
                      <strong>{option.title}</strong>
                      {option.location && <small>{option.location}</small>}
                    </span>
                    {option.estimatedCostPerPerson !== undefined && (
                      <b>
                        PHP{" "}
                        {option.estimatedCostPerPerson.toLocaleString("en-PH")}{" "}
                        / person
                      </b>
                    )}
                  </div>
                ))}
              </div>
            )}
            {plan.viewerResponse === "joined" ? (
              <>
                <div className="accepted">
                  <span>✓</span>
                  <div>
                    <strong>You’re on the plan.</strong>
                    <small>
                      Change your date choices anytime before the voting
                      deadline.
                    </small>
                  </div>
                </div>
                <button
                  className="button primary full"
                  onClick={() => onOpenPlan(plan)}
                >
                  Open the plan <span>→</span>
                </button>
              </>
            ) : (
              <div className="invite-actions">
                <button
                  className="button primary full"
                  disabled={loading}
                  onClick={onJoin}
                >
                  {plan.viewerResponse === "declined"
                    ? "Change to joining"
                    : "Join this plan"}{" "}
                  <span>→</span>
                </button>
                {plan.viewerResponse !== "declined" && (
                  <button
                    className="button quiet full"
                    disabled={loading}
                    onClick={onDecline}
                  >
                    Can’t make it
                  </button>
                )}
              </div>
            )}
            <p className="invite-help">
              You can update your response later using this same invitation.
            </p>
          </>
        ) : (
          <>
            <h1>This invitation isn’t available.</h1>
            <p>Ask the organizer for a fresh invite link.</p>
          </>
        )}
      </section>
      {notice && <Toast text={notice} />}
    </main>
  );
}
