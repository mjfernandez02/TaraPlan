import { useState } from "react";
import type { Plan } from "./planTypes";
import FinalizeDialogs from "./components/FinalizeDialogs";
import InfoHint from "./components/InfoHint";
import SelectControl from "./components/SelectControl";
import { parseTimeInput } from "./timeUtils";
import { authFetch } from "./api";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
const formatDate = (date: string) =>
  new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
const displayTime = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return `${hours % 12 || 12}:${String(minutes).padStart(2, "0")} ${hours < 12 ? "AM" : "PM"}`;
};

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await authFetch(`${API}${path}`, {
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
    plan.dateMode === "fixed" ? (plan.fixedDate ?? "") : "",
  );
  const [optionId, setOptionId] = useState("");
  const [time, setTime] = useState("");
  const [confirmDialog, setConfirmDialog] = useState(false);
  const [busy, setBusy] = useState(false);
  const option = plan.options.find((item) => item.id === optionId);
  const votedDates = plan.dates.filter((item) =>
    plan.availabilityCounts.some(
      (vote) => vote.date === item && vote.count > 0,
    ),
  );
  const votedTimes = plan.timeAvailabilityCounts
    .filter((item) => item.count > 0)
    .sort((left, right) => right.count - left.count);
  const votedIdeas = plan.options.filter((item) => item.voteCount > 0);
  const hasVotedDate = plan.dateMode === "fixed" || votedDates.includes(date);
  const hasVotedTime = votedTimes.some((item) => item.time === time);
  const hasVotedIdea = votedIdeas.some((item) => item.id === optionId);
  const pendingDateReplies =
    plan.dateMode === "poll"
      ? Math.max(0, plan.joinedCount - plan.availabilityReplyCount)
      : 0;
  const pendingOptionVotes = Math.max(
    0,
    plan.joinedCount - plan.optionVoteReplyCount,
  );

  async function finalize() {
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(`/plans/${plan.id}/finalize`, {
        userId,
        date,
        optionId,
        eventTime: time
          ? parseTimeInput(time)
            ? displayTime(parseTimeInput(time)!)
            : ""
          : "",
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
          The organizer will confirm the date, voted time, and group favorite
          idea. You can still vote while replies are open.
        </p>
      </section>
    );

  return (
    <>
      <section className="finalize-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">NEXT / CONFIRM THE PLAN</span>
            <h2>
              Ready to make it official?{" "}
              <InfoHint>
                Choose a date, time, and plan idea from the group vote. Poll
                dates and times, and the plan idea, each need at least one vote
                before finalizing.
              </InfoHint>
            </h2>
          </div>
          <span className="finalize-mark">03</span>
        </div>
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
              You can finalize after each required choice has at least one vote.
            </p>
          </div>
        )}
        <div className="finalize-fields">
          <label>
            Event date <span className="required-tag">Required</span>
            <SelectControl
              value={date}
              required
              placeholder="Pick a date"
              onChange={setDate}
              options={(plan.dateMode === "fixed"
                ? plan.fixedDate
                  ? [plan.fixedDate]
                  : []
                : votedDates
              ).map((item) => ({
                value: item,
                label: `${formatDate(item)}${plan.dateMode === "poll" ? ` · ${plan.availabilityCounts.find((vote) => vote.date === item)?.count} votes` : ""}`,
              }))}
            />
          </label>
          <label>
            Event time{" "}
            {plan.dateMode === "poll" ? (
              <span className="required-tag">Required</span>
            ) : (
              <small>Optional</small>
            )}
            {plan.dateMode === "poll" ? (
              <SelectControl
                value={time}
                required
                placeholder={votedTimes.length ? "Pick a time" : "No times yet"}
                onChange={setTime}
                options={votedTimes.map((item) => ({
                  value: item.time,
                  label: `${displayTime(item.time)} · ${item.count} ${item.count === 1 ? "vote" : "votes"}`,
                }))}
              />
            ) : (
              <input
                type="text"
                inputMode="text"
                placeholder="e.g. 8:30 AM"
                value={time}
                onChange={(event) => setTime(event.target.value)}
                aria-invalid={Boolean(time && !parseTimeInput(time))}
              />
            )}
          </label>
          <label>
            Plan idea <span className="required-tag">Required</span>
            <SelectControl
              value={optionId}
              required
              placeholder={
                votedIdeas.length ? "Pick an idea" : "No ideas have votes yet"
              }
              onChange={setOptionId}
              options={votedIdeas.map((item) => ({
                value: item.id,
                label: `${item.title} · ${item.voteCount} ${item.voteCount === 1 ? "vote" : "votes"}`,
              }))}
            />
          </label>
        </div>
        <div className="finalize-bottom">
          <span>
            After you confirm, this plan opens as an event page for the details.
          </span>
          <button
            className="button primary"
            disabled={
              !date ||
              !hasVotedIdea ||
              (plan.dateMode === "poll" && (!hasVotedDate || !hasVotedTime)) ||
              (plan.dateMode === "fixed" &&
                Boolean(time && !parseTimeInput(time)))
            }
            onClick={() => setConfirmDialog(true)}
          >
            Finalize plan <span>→</span>
          </button>
        </div>
      </section>
      <FinalizeDialogs
        confirmDialog={confirmDialog}
        setConfirmDialog={setConfirmDialog}
        date={date}
        option={option}
        time={parseTimeInput(time) ? displayTime(parseTimeInput(time)!) : ""}
        busy={busy}
        finalize={finalize}
        formatDate={formatDate}
      />
    </>
  );
}
