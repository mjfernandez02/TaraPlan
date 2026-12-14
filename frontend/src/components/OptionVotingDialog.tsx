import type { FormEvent } from "react";
import type { PlanOption } from "../planTypes";
import InfoHint from "./InfoHint";
export type OptionDialogState = "add" | "edit" | "details" | "delete" | null;
type Props = {
  dialog: OptionDialogState;
  setDialog: (value: OptionDialogState) => void;
  selected: PlanOption | null;
  mayManage: boolean;
  busy: boolean;
  saveOption: (event: FormEvent<HTMLFormElement>) => void;
  deleteOption: () => void;
  money: (amount: number) => string;
};
export default function OptionVotingDialog({
  dialog,
  setDialog,
  selected,
  mayManage,
  busy,
  saveOption,
  deleteOption,
  money,
}: Props) {
  return (
    <>
      {dialog && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDialog(null);
          }}
        >
          <section
            className="option-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="option-dialog-title"
          >
            <button
              className="dialog-close"
              aria-label="Close dialog"
              onClick={() => setDialog(null)}
            >
              ×
            </button>
            {dialog === "details" && selected && (
              <>
                <span className="eyebrow">
                  PLAN IDEA · {selected.voteCount}{" "}
                  {selected.voteCount === 1 ? "VOTE" : "VOTES"}
                </span>
                <h2 id="option-dialog-title">{selected.title}</h2>
                {selected.description && (
                  <p className="dialog-description">{selected.description}</p>
                )}
                <div className="detail-rows">
                  {selected.location && (
                    <div>
                      <span>LOCATION</span>
                      <strong>{selected.location}</strong>
                    </div>
                  )}
                  {selected.estimatedCostPerPerson !== undefined && (
                    <div>
                      <span>ESTIMATED SHARED COST</span>
                      <strong>
                        {money(selected.estimatedCostPerPerson)} per person
                      </strong>
                    </div>
                  )}
                  <div>
                    <span>ADDED BY</span>
                    <strong>{selected.createdByName}</strong>
                  </div>
                </div>
                {mayManage && (
                  <div className="dialog-actions">
                    <button
                      className="button outline"
                      onClick={() => setDialog("edit")}
                    >
                      Edit idea
                    </button>
                    <button
                      className="button remove-option"
                      onClick={() => setDialog("delete")}
                    >
                      Delete idea
                    </button>
                  </div>
                )}
              </>
            )}
            {(dialog === "add" || dialog === "edit") && (
              <>
                <span className="eyebrow">
                  {dialog === "add" ? "ADD A POSSIBILITY" : "UPDATE THIS IDEA"}
                </span>
                <h2 id="option-dialog-title">
                  {dialog === "add" ? "Add a plan idea" : "Edit plan idea"}
                  <InfoHint>
                    Share enough detail to help the group make a choice.
                  </InfoHint>
                </h2>
                <form className="option-form" onSubmit={saveOption}>
                  <label>
                    Idea name
                    <input
                      name="title"
                      required
                      minLength={2}
                      maxLength={80}
                      defaultValue={dialog === "edit" ? selected?.title : ""}
                      placeholder="e.g. Island hopping"
                    />
                  </label>
                  <label>
                    What is it like? <span>Optional</span>
                    <textarea
                      name="description"
                      rows={3}
                      maxLength={500}
                      defaultValue={
                        dialog === "edit" ? selected?.description : ""
                      }
                      placeholder="e.g. Swim, snorkel, and have lunch"
                    />
                  </label>
                  <label>
                    Location <span>Optional</span>
                    <input
                      name="location"
                      maxLength={120}
                      defaultValue={dialog === "edit" ? selected?.location : ""}
                      placeholder="e.g. Coron Bay"
                    />
                  </label>
                  <label>
                    Estimated cost per person (PHP) <span>Optional</span>
                    <input
                      name="cost"
                      type="number"
                      min="0"
                      max="10000000"
                      step="1"
                      defaultValue={
                        dialog === "edit"
                          ? selected?.estimatedCostPerPerson
                          : ""
                      }
                      placeholder="e.g. 2300"
                    />
                  </label>
                  <button className="button primary full" disabled={busy}>
                    {busy
                      ? "Saving…"
                      : dialog === "add"
                        ? "Add this idea"
                        : "Save changes"}{" "}
                    <span>→</span>
                  </button>
                </form>
              </>
            )}
            {dialog === "delete" && selected && (
              <>
                <span className="eyebrow">REMOVE A PLAN IDEA</span>
                <h2 id="option-dialog-title">Delete “{selected.title}”?</h2>
                <p className="dialog-intro">
                  Its votes will be removed too. The rest of the plan stays as
                  it is.
                </p>
                <div className="dialog-actions">
                  <button
                    className="button outline"
                    onClick={() => setDialog("details")}
                  >
                    Keep idea
                  </button>
                  <button
                    className="button remove-option"
                    disabled={busy}
                    onClick={() => void deleteOption()}
                  >
                    {busy ? "Deleting…" : "Delete idea"}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}
