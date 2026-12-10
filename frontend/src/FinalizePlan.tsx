import { useState } from "react";
import type { Plan } from "./planTypes";
import FinalizeDialogs from "./components/FinalizeDialogs";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(data.error ?? "Could not finalize this plan.");
  return data as T;
}

export default function FinalizePlan({
  plan,
  userId,
  onPlanChange,
  onOpenEvent,
  notify,
}: {
  plan: Plan;
  userId: string;
  onPlanChange: (plan: Plan) => void;
  onOpenEvent: () => void;
  notify: (message: string) => void;
}) {
  const [date, setDate] = useState(
    plan.finalDate ?? (plan.dateMode === "fixed" ? (plan.fixedDate ?? "") : ""),
  );
  const [optionId, setOptionId] = useState(plan.finalOptionId ?? "");
  const [timeDialog, setTimeDialog] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(false);
  const [hour, setHour] = useState("08");
  const [minute, setMinute] = useState("00");
  const [period, setPeriod] = useState("AM");
  const [time, setTime] = useState(plan.eventTime ?? "");
  const [busy, setBusy] = useState(false);
  const option = plan.options.find((item) => item.id === optionId);
  const pendingDateReplies =
    plan.dateMode === "poll"
      ? Math.max(0, plan.joinedCount - plan.availabilityReplyCount)
      : 0;
  const pendingOptionVotes = plan.options.length
    ? Math.max(0, plan.joinedCount - plan.optionVoteReplyCount)
    : 0;

  async function finalize() {
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(`/plans/${plan.id}/finalize`, {
        userId,
        date,
        optionId,
        eventTime: time,
        eventLocation: option?.location ?? "",
      });
      onPlanChange(result.plan);
      setConfirmDialog(false);
      notify("Plan finalized. The event details are ready.");
      onOpenEvent();
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not finalize the plan.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (plan.finalizedAt)
    return (
      <section className="finalized-banner">
        <div>
          <span className="eyebrow">THE PLAN IS SET</span>
          <strong>
            {plan.finalDate
              ? formatDate(plan.finalDate)
              : "Event details ready"}
          </strong>
          <p>
            The date and idea are settled. Open the event page to organize the
            details.
          </p>
        </div>
        <button className="button primary" onClick={onOpenEvent}>
          Open event page <span>→</span>
        </button>
      </section>
    );
  if (plan.ownerId !== userId)
    return (
      <section className="finalize-waiting">
        <span className="eyebrow">NEXT / FINALIZE TOGETHER</span>
        <strong>Waiting for the organizer to confirm the plan.</strong>
        <p>
          They’ll choose the event date and the group’s preferred idea. You can
          still update your availability and vote while replies are open.
        </p>
      </section>
    );

  return (
    <>
      <section className="finalize-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">NEXT / CONFIRM THE PLAN</span>
            <h2>Ready to make it official?</h2>
          </div>
          <span className="finalize-mark">03</span>
        </div>
        <p className="section-copy">
          Choose the date and idea your group settled on. You can add the event
          time now or update it later.
        </p>
        {(pendingDateReplies > 0 || pendingOptionVotes > 0) && (
          <div className="reply-reminder">
            <span aria-hidden="true">i</span>
            <p>
              <strong>
                {[
                  pendingDateReplies > 0
                    ? `${pendingDateReplies} ${pendingDateReplies === 1 ? "person has" : "people have"} not replied with dates`
                    : "",
                  pendingOptionVotes > 0
                    ? `${pendingOptionVotes} ${pendingOptionVotes === 1 ? "person has" : "people have"} not voted on an idea`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
                .
              </strong>{" "}
              You can finalize now or wait for more replies.
            </p>
          </div>
        )}
        <div className="finalize-fields">
          <label>
            Event date
            <select
              value={date}
              onChange={(event) => setDate(event.target.value)}
            >
              <option value="">Choose a date</option>
              {(plan.dateMode === "fixed"
                ? plan.fixedDate
                  ? [plan.fixedDate]
                  : []
                : plan.dates
              ).map((item) => (
                <option key={item} value={item}>
                  {formatDate(item)}
                </option>
              ))}
            </select>
          </label>
          {plan.options.length > 0 && (
            <label>
              Preferred idea
              <select
                value={optionId}
                onChange={(event) => setOptionId(event.target.value)}
              >
                <option value="">Choose an idea</option>
                {plan.options.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title} · {item.voteCount}{" "}
                    {item.voteCount === 1 ? "vote" : "votes"}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="time-choice">
            <span>
              Event time <small>Optional</small>
            </span>
            <button
              className="button outline"
              onClick={() => setTimeDialog(true)}
            >
              {time || "Choose time"} <span aria-hidden="true">◷</span>
            </button>
          </div>
        </div>
        <div className="finalize-bottom">
          <span>
            After you confirm, this plan opens as an event page for the details.
          </span>
          <button
            className="button primary"
            disabled={!date || (plan.options.length > 0 && !optionId)}
            onClick={() => setConfirmDialog(true)}
          >
            Finalize plan <span>→</span>
          </button>
        </div>
      </section>
      <FinalizeDialogs
        timeDialog={timeDialog}
        setTimeDialog={setTimeDialog}
        confirmDialog={confirmDialog}
        setConfirmDialog={setConfirmDialog}
        hour={hour}
        setHour={setHour}
        minute={minute}
        setMinute={setMinute}
        period={period}
        setPeriod={setPeriod}
        setTime={setTime}
        date={date}
        option={option}
        time={time}
        busy={busy}
        finalize={finalize}
        formatDate={formatDate}
      />
    </>
  );
}
