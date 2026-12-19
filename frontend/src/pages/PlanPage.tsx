import { useState, type FormEvent } from "react";
import { formatDate, localDate } from "../api";
import FinalizePlan from "../FinalizePlan";
import OptionVoting from "../OptionVoting";
import type { Plan, User } from "../planTypes";
import DateCalendar from "../components/DateCalendar";
import InfoHint from "../components/InfoHint";
import SelectControl from "../components/SelectControl";
import { parseTimeInput } from "../timeUtils";
import PlanMembers from "../components/PlanMembers";

const displayTime = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
};

type Props = {
  plan: Plan;
  user: User;
  loading: boolean;
  onBack: () => void;
  onInvite: (plan: Plan) => void;
  onSaveAvailability: (dates: string[], times: string[]) => void;
  onSuggestTime: (time: string) => void;
  onEditTimeSuggestion: (oldTime: string, newTime: string) => Promise<boolean>;
  onDeleteTimeSuggestion: (time: string) => void;
  onPlanChange: (plan: Plan) => void;
  onOpenEvent: () => void;
  notify: (message: string) => void;
  onLeave: () => void;
};

export default function PlanPage({
  plan,
  user,
  loading,
  onBack,
  onInvite,
  onSaveAvailability,
  onSuggestTime,
  onEditTimeSuggestion,
  onDeleteTimeSuggestion,
  onPlanChange,
  onOpenEvent,
  notify,
  onLeave,
}: Props) {
  const [suggestedHour, setSuggestedHour] = useState("08");
  const [suggestedMinute, setSuggestedMinute] = useState("00");
  const [suggestedPeriod, setSuggestedPeriod] = useState<"AM" | "PM">("AM");
  const [editingTime, setEditingTime] = useState<string | null>(null);
  const suggestedTime = `${suggestedHour}:${suggestedMinute} ${suggestedPeriod}`;
  const selectedTimes = plan.myTimeAvailability ?? [];
  const timeCounts = Object.fromEntries(
    plan.timeAvailabilityCounts.map(({ time, count }) => [time, count]),
  );

  function toggleTime(time: string) {
    const times = selectedTimes.includes(time)
      ? selectedTimes.filter((item) => item !== time)
      : [...selectedTimes, time];
    onSaveAvailability(plan.myAvailability ?? [], times);
  }

  async function submitTimeSuggestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedTime = parseTimeInput(suggestedTime);
    if (!normalizedTime) return;
    if (editingTime) {
      if (await onEditTimeSuggestion(editingTime, normalizedTime))
        setEditingTime(null);
    } else {
      onSuggestTime(normalizedTime);
    }
  }

  function startEditingTime(time: string) {
    const [hours, minutes] = time.split(":").map(Number);
    setSuggestedHour(String(hours % 12 || 12).padStart(2, "0"));
    setSuggestedMinute(String(minutes).padStart(2, "0"));
    setSuggestedPeriod(hours < 12 ? "AM" : "PM");
    setEditingTime(time);
  }

  function removeTimeSuggestion(time: string) {
    if (window.confirm(`Remove ${displayTime(time)}? Votes for this time will be cleared.`))
      onDeleteTimeSuggestion(time);
  }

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

      <PlanMembers
        plan={plan}
        user={user}
        onPlanChange={onPlanChange}
        onLeave={onLeave}
        notify={notify}
      />

      {plan.dateMode === "poll" && (
        <section className="section-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">01 / FIND A DATE</span>
              <h2>
                When can everyone make it?{" "}
                <InfoHint>
                  Choose every future date and suggested time you’re free. You
                  can update your votes before the deadline.
                </InfoHint>
              </h2>
            </div>
            <div className="poll-status">
              {plan.availabilityReplyCount} / {plan.joinedCount} replied
              {plan.votingDeadline && (
                <span>Replies by {formatDate(plan.votingDeadline)}</span>
              )}
            </div>
          </div>
          <div className="date-poll-layout">
            <DateCalendar
              selected={plan.myAvailability ?? []}
              minDate={localDate()}
              counts={Object.fromEntries(
                plan.availabilityCounts.map(({ date, count }) => [date, count]),
              )}
              onChange={(dates) => onSaveAvailability(dates, selectedTimes)}
              disabled={loading}
            />
            <div className="time-vote-panel">
              <span className="eyebrow">VOTE ON A TIME</span>
              <h3>What time works for you?</h3>
              <form
                className="time-suggest-form"
                onSubmit={submitTimeSuggestion}
              >
                  <label>{editingTime ? `Edit ${displayTime(editingTime)}` : "Suggest a time"}</label>
                <div className="time-suggest-controls">
                  <label className="time-suggest-field">
                    <span>Hour</span>
                    <SelectControl
                      value={suggestedHour}
                      onChange={setSuggestedHour}
                      disabled={loading}
                      options={Array.from({ length: 12 }, (_, index) =>
                        String(index + 1).padStart(2, "0"),
                      ).map((value) => ({ value, label: value }))}
                    />
                  </label>
                  <span className="time-suggest-colon" aria-hidden="true">:</span>
                  <label className="time-suggest-field">
                    <span>Minute</span>
                    <SelectControl
                      value={suggestedMinute}
                      onChange={setSuggestedMinute}
                      disabled={loading}
                      options={Array.from({ length: 12 }, (_, index) =>
                        String(index * 5).padStart(2, "0"),
                      ).map((value) => ({
                        value,
                        label: value,
                      }))}
                    />
                  </label>
                  <div className="time-suggest-period">
                    <span>Period</span>
                    <div role="group" aria-label="AM or PM">
                      {(["AM", "PM"] as const).map((period) => (
                        <button
                          type="button"
                          key={period}
                          className={suggestedPeriod === period ? "active" : ""}
                          aria-pressed={suggestedPeriod === period}
                          disabled={loading}
                          onClick={() => setSuggestedPeriod(period)}
                        >
                          {period}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    className="button outline"
                    disabled={loading}
                  >
                    {editingTime ? "Save time" : "Suggest"}
                  </button>
                  {editingTime && (
                    <button
                      className="time-suggest-cancel"
                      type="button"
                      disabled={loading}
                      onClick={() => setEditingTime(null)}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
              {plan.timeSuggestions.length === 0 ? (
                <p className="no-time-suggestions">
                  No times yet. Be the first to suggest one.
                </p>
              ) : (
                <div className="time-vote-options">
                  {plan.timeSuggestions.map((value) => {
                    const picked = selectedTimes.includes(value);
                    const count = timeCounts[value] ?? 0;
                    const suggestion = plan.timeSuggestionDetails?.find((item) => item.time === value);
                    const mayManageSuggestion = Boolean(
                      suggestion &&
                      (suggestion.suggestedById === user.id || plan.ownerId === user.id) &&
                      !plan.finalizedAt &&
                      (!plan.votingDeadline || plan.votingDeadline >= localDate()),
                    );
                    return (
                      <div
                        key={value}
                        className={`time-vote-option ${picked ? "picked" : ""}`}
                      >
                        <button
                          type="button"
                          className="time-vote-choice"
                          aria-pressed={picked}
                          disabled={loading}
                          onClick={() => toggleTime(value)}
                        >
                          <span>{displayTime(value)}</span>
                          <span className="time-vote-meta">
                            <small>{count} {count === 1 ? "vote" : "votes"}</small>
                          </span>
                        </button>
                        {mayManageSuggestion && (
                          <div className="time-suggestion-actions">
                            <button type="button" disabled={loading} onClick={() => startEditingTime(value)}>Edit</button>
                            <button type="button" disabled={loading} onClick={() => removeTimeSuggestion(value)}>Delete</button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}
      {plan.dateMode === "fixed" && (
        <section className="section-card fixed-date-card">
          <span className="eyebrow">THE DAY IS SET</span>
          <h2>{formatDate(plan.fixedDate!)}</h2>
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
