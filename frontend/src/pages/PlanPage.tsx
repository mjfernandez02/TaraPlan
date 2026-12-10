import type { FormEvent } from "react";
import { formatDate, localDate } from "../api";
import FinalizePlan from "../FinalizePlan";
import OptionVoting from "../OptionVoting";
import type { Plan, User } from "../planTypes";

type Props = {
  plan: Plan;
  user: User;
  loading: boolean;
  onBack: () => void;
  onInvite: (plan: Plan) => void;
  onSaveAvailability: (dates: string[]) => void;
  onAddDates: (event: FormEvent<HTMLFormElement>) => void;
  onPlanChange: (plan: Plan) => void;
  onOpenEvent: () => void;
  notify: (message: string) => void;
};

export default function PlanPage({
  plan,
  user,
  loading,
  onBack,
  onInvite,
  onSaveAvailability,
  onAddDates,
  onPlanChange,
  onOpenEvent,
  notify,
}: Props) {
  return (
    <>
      <button className="back" onClick={onBack}>
        ← My plans
      </button>
      <div className="plan-head">
        <div>
          <span className="eyebrow">
            {plan.dateMode === "fixed"
              ? `DATE SET · ${formatDate(plan.fixedDate!)}`
              : "PICK A DATE TOGETHER"}
          </span>
          <h1>{plan.title}</h1>
          {plan.note && <p>{plan.note}</p>}
          <span className="muted">
            Created by {plan.ownerName} · {plan.joinedCount}{" "}
            {plan.joinedCount === 1 ? "person" : "people"}
          </span>
        </div>
        <button className="button primary" onClick={() => onInvite(plan)}>
          ↗ Invite people
        </button>
      </div>

      {plan.dateMode === "poll" && (
        <section className="section-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">01 / FIND A DATE</span>
              <h2>When can everyone make it?</h2>
            </div>
            <div className="poll-status">
              {plan.availabilityReplyCount} / {plan.joinedCount} replied
              {plan.votingDeadline && (
                <span>Replies by {formatDate(plan.votingDeadline)}</span>
              )}
            </div>
          </div>
          <p className="section-copy">
            Pick every date you’re free. You can change your choices later.
          </p>
          <div className="date-options">
            {plan.dates.map((date) => {
              const picked = plan.myAvailability?.includes(date);
              const count =
                plan.availabilityCounts.find((item) => item.date === date)
                  ?.count ?? 0;
              return (
                <button
                  key={date}
                  className={`date-option ${picked ? "picked" : ""}`}
                  disabled={loading}
                  onClick={() =>
                    onSaveAvailability(
                      picked
                        ? (plan.myAvailability ?? []).filter(
                            (item) => item !== date,
                          )
                        : [...(plan.myAvailability ?? []), date],
                    )
                  }
                >
                  <span>{formatDate(date)}</span>
                  <strong>{count} free</strong>
                  <span className="pick-mark">{picked ? "✓" : "+"}</span>
                </button>
              );
            })}
          </div>
          {plan.dates.length === 0 ? (
            <p className="soft-warning">
              No date options yet. The organizer can add some below.
            </p>
          ) : (
            <p className="date-recovery">
              {plan.ownerId === user.id
                ? "No date works for everyone? Add more options below, then share the plan again."
                : "None of these dates work? Let the organizer know so they can add more options."}
            </p>
          )}
          {plan.ownerId === user.id && (
            <form className="add-dates" onSubmit={onAddDates}>
              <div className="add-date-fields">
                <label>
                  Add date options{" "}
                  <small>You can add dates after the poll starts.</small>
                  <div className="date-inputs">
                    <input
                      type="date"
                      name="moreDates"
                      min={localDate()}
                      required
                    />
                    <input type="date" name="moreDates" min={localDate()} />
                  </div>
                </label>
                <label>
                  {plan.votingDeadline && plan.votingDeadline < localDate()
                    ? "Reopen replies until"
                    : "Extend reply deadline"}
                  <small>
                    {plan.votingDeadline && plan.votingDeadline < localDate()
                      ? "Set a new date so everyone can respond."
                      : "Optional. Leave blank to keep the current deadline."}
                  </small>
                  <input
                    type="date"
                    name="votingDeadline"
                    min={localDate()}
                    required={Boolean(
                      plan.votingDeadline && plan.votingDeadline < localDate(),
                    )}
                  />
                </label>
              </div>
              <button className="button outline" disabled={loading}>
                ＋ Add dates
              </button>
            </form>
          )}
        </section>
      )}
      {plan.dateMode === "fixed" && (
        <section className="section-card fixed-date-card">
          <span className="eyebrow">THE DAY IS SET</span>
          <h2>{formatDate(plan.fixedDate!)}</h2>
          <p>Share the plan with your group so everyone has the details.</p>
          <button className="button outline" onClick={() => onInvite(plan)}>
            ↗ Copy invite link
          </button>
        </section>
      )}
      <OptionVoting
        plan={plan}
        userId={user.id}
        onPlanChange={onPlanChange}
        notify={notify}
      />
      <FinalizePlan
        plan={plan}
        userId={user.id}
        onPlanChange={onPlanChange}
        onOpenEvent={onOpenEvent}
        notify={notify}
      />
    </>
  );
}
