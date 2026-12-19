import type { ComponentType, Dispatch, SetStateAction } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { Contribution, Plan, PlanCost, PlanNeed } from "../planTypes";
import ContributionDialogs from "./ContributionDialogs";
import NeedCostDialogs from "./NeedCostDialogs";

type Dialog =
  | "event"
  | "event-delete"
  | "need-add"
  | "need-edit"
  | "need-delete"
  | "cost-add"
  | "cost-edit"
  | "cost-delete"
  | "payment"
  | "contribution-add"
  | "proof"
  | null;
type Props = {
  dialog: Dialog;
  setDialog: (dialog: Dialog) => void;
  busy: boolean;
  plan: Plan;
  userId: string;
  eventLocation: string;
  eventTime: string;
  setEventTime: (time: string) => void;
  need: PlanNeed | null;
  cost: PlanCost | null;
  contribution: Contribution | null;
  contributionStatus: "unmarked" | "marked_paid";
  setContributionStatus: Dispatch<SetStateAction<"unmarked" | "marked_paid">>;
  previewUrl: string;
  removeProof: boolean;
  setRemoveProof: (remove: boolean) => void;
  proofView: { dataUrl: string; name?: string } | null;
  TimePicker: ComponentType<{
    value: string;
    onChange: (time: string) => void;
  }>;
  saveEvent: (event: FormEvent<HTMLFormElement>) => void;
  deleteEvent: () => void;
  saveNeed: (event: FormEvent<HTMLFormElement>) => void;
  deleteNeed: () => void;
  saveCost: (event: FormEvent<HTMLFormElement>) => void;
  deleteCost: () => void;
  saveContribution: (event: FormEvent<HTMLFormElement>) => void;
  chooseProof: (event: ChangeEvent<HTMLInputElement>) => void;
};

export default function EventDialogs(props: Props) {
  const {
    dialog,
    setDialog,
    busy,
    plan,
    userId,
    eventLocation,
    eventTime,
    setEventTime,
    need,
    cost,
    contribution,
    contributionStatus,
    setContributionStatus,
    previewUrl,
    removeProof,
    setRemoveProof,
    proofView,
    TimePicker,
    saveEvent,
    deleteEvent,
    saveNeed,
    deleteNeed,
    saveCost,
    deleteCost,
    saveContribution,
    chooseProof,
  } = props;
  return (
    <>
      {dialog && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setDialog(null);
          }}
        >
          <section
            className="option-dialog event-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="event-dialog-title"
          >
            <button
              className="dialog-close"
              aria-label="Close dialog"
              onClick={() => !busy && setDialog(null)}
            >
              ×
            </button>
            {dialog === "event" && (
              <>
                <span className="eyebrow">CONFIRMED PLAN</span>
                <h2 id="event-dialog-title">Edit event details</h2>
                <form className="option-form" onSubmit={saveEvent}>
                  <label>
                    Meet-up location
                    <input
                      name="eventLocation"
                      maxLength={160}
                      defaultValue={eventLocation}
                      placeholder="e.g. Coron Bay"
                    />
                  </label>
                  <TimePicker value={eventTime} onChange={setEventTime} />
                  <button className="button primary full" disabled={busy}>
                    {busy ? "Saving…" : "Save event details"} <span>→</span>
                  </button>
                </form>
              </>
            )}
            {dialog === "event-delete" && (
              <>
                <span className="eyebrow">PERMANENT EVENT REMOVAL</span>
                <h2 id="event-dialog-title">
                  Delete this event and everything in it?
                </h2>
                <p className="dialog-intro">
                  This permanently removes the plan, invite link, dates, votes,
                  checklist, shared costs, member updates, and proof photos for
                  everyone. There’s no undo.
                </p>
                <div className="dialog-actions">
                  <button
                    className="button outline"
                    disabled={busy}
                    onClick={() => setDialog(null)}
                  >
                    Keep event
                  </button>
                  <button
                    className="button remove-option"
                    disabled={busy}
                    onClick={() => void deleteEvent()}
                  >
                    {busy ? "Deleting everything…" : "Delete everything"}
                  </button>
                </div>
              </>
            )}
            <NeedCostDialogs
              dialog={
                dialog === "need-add" ||
                dialog === "need-edit" ||
                dialog === "need-delete" ||
                dialog === "cost-add" ||
                dialog === "cost-edit" ||
                dialog === "cost-delete"
                  ? dialog
                  : null
              }
              setDialog={setDialog}
              busy={busy}
              plan={plan}
              userId={userId}
              need={need}
              cost={cost}
              saveNeed={saveNeed}
              deleteNeed={deleteNeed}
              saveCost={saveCost}
              deleteCost={deleteCost}
            />
            <ContributionDialogs
              dialog={
                dialog === "payment" ||
                dialog === "contribution-add" ||
                dialog === "proof"
                  ? dialog
                  : null
              }
              contribution={contribution}
              contributionStatus={contributionStatus}
              setContributionStatus={setContributionStatus}
              previewUrl={previewUrl}
              removeProof={removeProof}
              setRemoveProof={setRemoveProof}
              proofView={proofView}
              plan={plan}
              userId={userId}
              busy={busy}
              chooseProof={chooseProof}
              saveContribution={saveContribution}
            />
          </section>
        </div>
      )}
    </>
  );
}
