import { useMemo, useState, type FormEvent } from "react";
import type { Plan, PlanOption } from "./planTypes";
import OptionVotingDialog, {
  type OptionDialogState,
} from "./components/OptionVotingDialog";
import InfoHint from "./components/InfoHint";
import { authFetch } from "./api";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
type Dialog = OptionDialogState;

async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await authFetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      data.error ?? "Could not save that change. Please try again.",
    );
  return data as T;
}

export default function OptionVoting({
  plan,
  userId,
  onPlanChange,
  notify,
}: {
  plan: Plan;
  userId: string;
  onPlanChange: (plan: Plan) => void;
  notify: (message: string) => void;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [selected, setSelected] = useState<PlanOption | null>(null);
  const [busy, setBusy] = useState(false);
  const closed = Boolean(
    plan.votingDeadline &&
    plan.votingDeadline < new Date().toISOString().slice(0, 10),
  );
  const highestVotes = useMemo(
    () => Math.max(0, ...plan.options.map((option) => option.voteCount)),
    [plan.options],
  );
  const mayManage = selected
    ? selected.createdById === userId || plan.ownerId === userId
    : false;

  function open(next: Dialog, option?: PlanOption) {
    setSelected(option ?? null);
    setDialog(next);
  }
  function acceptPlan(result: { plan: Plan }, message: string) {
    onPlanChange(result.plan);
    setDialog(null);
    notify(message);
  }

  async function vote(option: PlanOption) {
    if (closed || busy) return;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/options/${option.id}/vote`,
        { userId, remove: option.myVote },
      );
      onPlanChange(result.plan);
      notify(
        option.myVote
          ? "Your vote was removed from that option."
          : "Your vote is saved. You can change it before the deadline.",
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not save your vote.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveOption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const cost = String(form.get("cost") ?? "").trim();
    const payload = {
      userId,
      title: form.get("title"),
      description: form.get("description"),
      location: form.get("location"),
      estimatedCostPerPerson: cost ? Number(cost) : undefined,
    };
    const path =
      dialog === "edit" && selected
        ? `/plans/${plan.id}/options/${selected.id}/edit`
        : `/plans/${plan.id}/options`;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(path, payload);
      acceptPlan(
        result,
        dialog === "edit"
          ? "Option details updated."
          : "Your idea has been added to the plan.",
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not save this option.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteOption() {
    if (!selected || busy) return;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/options/${selected.id}/delete`,
        { userId },
      );
      acceptPlan(result, "Option removed from the plan.");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not remove this option.",
      );
    } finally {
      setBusy(false);
    }
  }

  const money = (amount: number) =>
    new Intl.NumberFormat("en-PH", {
      style: "currency",
      currency: "PHP",
      maximumFractionDigits: 0,
    }).format(amount);

  return (
    <>
      <section className="section-card option-section">
        <div className="section-heading">
          <div>
            <span className="eyebrow">02 / PICK THE SHAPE</span>
            <h2>
              Which plan feels right?{" "}
              <InfoHint>
                Choose the idea you like best. You can change your vote while
                voting is open. Add a destination, activity, or simple idea for
                the group to consider.
              </InfoHint>
            </h2>
          </div>
          <div className={`poll-status ${closed ? "poll-closed" : ""}`}>
            {closed
              ? "Voting closed"
              : `${plan.optionVoteReplyCount} / ${plan.joinedCount} voted`}
            {plan.votingDeadline && (
              <span>
                {closed
                  ? `Closed ${new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${plan.votingDeadline}T00:00:00Z`))}`
                  : `Vote by ${new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${plan.votingDeadline}T00:00:00Z`))}`}
              </span>
            )}
          </div>
        </div>
        {plan.options.length ? (
          <>
            <div
              className={`option-grid ${plan.options.length > 2 ? "option-grid-scroll" : ""}`}
              role="region"
              aria-label={
                plan.options.length > 2
                  ? "Plan ideas. Scroll to see two ideas at a time."
                  : "Plan ideas"
              }
              tabIndex={plan.options.length > 2 ? 0 : undefined}
            >
              {plan.options.map((option) => (
                <article
                  className={`option-card ${option.myVote ? "option-picked" : ""} ${highestVotes > 0 && option.voteCount === highestVotes ? "option-top" : ""}`}
                  key={option.id}
                >
                  <div className="option-card-head">
                    <span className="eyebrow">PLAN IDEA</span>
                    <button
                      className="details-button"
                      aria-label={`Details for ${option.title}`}
                      title="See location, estimate, and description"
                      onClick={() => open("details", option)}
                    >
                      <span aria-hidden="true">i</span>
                      <span>Details</span>
                    </button>
                  </div>
                  <h3>{option.title}</h3>
                  {option.description && (
                    <div className="option-description">
                      <span className="option-info-label">ABOUT THIS IDEA</span>
                      <p className="option-summary">{option.description}</p>
                    </div>
                  )}
                  <div
                    className="option-meta option-info-grid"
                    role="group"
                    aria-label={
                      [
                        option.location ? `Location: ${option.location}` : "",
                        option.estimatedCostPerPerson !== undefined
                          ? `Estimated cost per person: ${money(option.estimatedCostPerPerson)}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(". ") || undefined
                    }
                  >
                    {option.location && <span>⌖ {option.location}</span>}
                    {option.estimatedCostPerPerson !== undefined && (
                      <strong>
                        {money(option.estimatedCostPerPerson)}{" "}
                        <small>per person</small>
                      </strong>
                    )}
                  </div>
                  <div className="option-card-footer">
                    <span className="vote-total">
                      <span className="vote-dot">
                        {option.voteCount ? "✓" : "•"}
                      </span>
                      {option.voteCount}{" "}
                      {option.voteCount === 1 ? "vote" : "votes"}
                    </span>
                    <button
                      className={`button ${option.myVote ? "vote-selected" : "outline"}`}
                      disabled={closed || busy}
                      onClick={() => void vote(option)}
                    >
                      {closed
                        ? "Voting closed"
                        : option.myVote
                          ? "Your choice"
                          : plan.options.some((item) => item.myVote)
                            ? "Change vote"
                            : "Vote for this"}{" "}
                      {option.myVote && <span>✓</span>}
                    </button>
                  </div>
                </article>
              ))}
            </div>
            {plan.options.length > 2 && (
              <p className="option-scroll-hint">
                Scroll to explore all ideas · two shown at a time
              </p>
            )}
          </>
        ) : (
          <div className="option-empty">
            <span>✳</span>
            <strong>What would make this day special?</strong>
          </div>
        )}
        {!closed && (
          <button className="button add-option" onClick={() => open("add")}>
            ＋ Add an idea
          </button>
        )}
        {closed && (
          <p className="option-closed-note">
            You can still review the ideas. Ask the organizer to reopen replies
            if the group needs more time.
          </p>
        )}
      </section>

      <OptionVotingDialog
        dialog={dialog}
        setDialog={setDialog}
        selected={selected}
        mayManage={mayManage}
        busy={busy}
        saveOption={saveOption}
        deleteOption={deleteOption}
        money={money}
      />
    </>
  );
}
