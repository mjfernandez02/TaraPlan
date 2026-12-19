import type { FormEvent } from "react";
import type { Plan, PlanCost, PlanNeed } from "../planTypes";
import SelectControl from "./SelectControl";
type Dialog =
  | "need-add"
  | "need-edit"
  | "need-delete"
  | "cost-add"
  | "cost-edit"
  | "cost-delete"
  | null;
type Props = {
  dialog: Dialog;
  setDialog: (dialog: Dialog | null) => void;
  busy: boolean;
  plan: Plan;
  need: PlanNeed | null;
  cost: PlanCost | null;
  saveNeed: (event: FormEvent<HTMLFormElement>) => void;
  deleteNeed: () => void;
  saveCost: (event: FormEvent<HTMLFormElement>) => void;
  deleteCost: () => void;
};
export default function NeedCostDialogs({
  dialog,
  setDialog,
  busy,
  plan,
  need,
  cost,
  saveNeed,
  deleteNeed,
  saveCost,
  deleteCost,
}: Props) {
  return (
    <>
      {(dialog === "need-add" || dialog === "need-edit") && (
        <>
          <span className="eyebrow">CHECKLIST ITEM</span>
          <h2 id="event-dialog-title">
            {dialog === "need-add" ? "Add a need" : "Edit checklist item"}
          </h2>
          <form className="option-form" onSubmit={saveNeed}>
            <label>
              Item name
              <input
                name="title"
                required
                minLength={2}
                maxLength={100}
                defaultValue={need?.title ?? ""}
                placeholder="e.g. Snacks"
              />
            </label>
            <label>
              Details <span>Optional</span>
              <textarea
                name="details"
                maxLength={300}
                rows={2}
                defaultValue={need?.details ?? ""}
                placeholder="e.g. Bring enough for everyone"
              />
            </label>
            <label>
              Person responsible
              <SelectControl
                name="responsibleId"
                defaultValue={need?.responsibleId ?? ""}
                includePlaceholderOption
                placeholder="No one assigned"
                options={plan.members.map((member) => ({
                  value: member.id,
                  label: member.displayName,
                }))}
              />
            </label>
            <label>
              Status
              <SelectControl
                name="status"
                defaultValue={need?.status ?? "needed"}
                options={[
                  { value: "needed", label: "Needed" },
                  { value: "offered", label: "Offered" },
                  { value: "covered", label: "Covered" },
                ]}
              />
            </label>
            <button className="button primary full" disabled={busy}>
              {busy
                ? "Saving…"
                : dialog === "need-add"
                  ? "Add to checklist"
                  : "Save changes"}{" "}
              <span>→</span>
            </button>
          </form>
        </>
      )}
      {dialog === "need-delete" && need && (
        <>
          <span className="eyebrow">REMOVE CHECKLIST ITEM</span>
          <h2 id="event-dialog-title">Delete “{need.title}”?</h2>
          <p className="dialog-intro">
            The item and its assigned person will be removed from this event.
          </p>
          <div className="dialog-actions">
            <button className="button outline" onClick={() => setDialog(null)}>
              Keep item
            </button>
            <button
              className="button remove-option"
              disabled={busy}
              onClick={() => void deleteNeed()}
            >
              {busy ? "Deleting…" : "Delete item"}
            </button>
          </div>
        </>
      )}
      {(dialog === "cost-add" || dialog === "cost-edit") && (
        <>
          <span className="eyebrow">SHARED COST</span>
          <h2 id="event-dialog-title">
            {dialog === "cost-add" ? "Add a cost" : "Edit cost"}
          </h2>
          <form className="option-form" onSubmit={saveCost}>
            <label>
              What needs to be paid?
              <input
                name="title"
                required
                minLength={2}
                maxLength={100}
                defaultValue={cost?.title ?? ""}
                placeholder="e.g. Boat rental"
              />
            </label>
            <label>
              Total cost (PHP)
              <input
                name="amount"
                type="number"
                min="0"
                step="0.01"
                required
                defaultValue={cost?.amount ?? ""}
                placeholder="e.g. 5000"
              />
            </label>
            <label>
              Person responsible <span>Optional</span>
              <SelectControl
                name="responsibleId"
                defaultValue={cost?.responsibleId ?? ""}
                includePlaceholderOption
                placeholder="No one assigned"
                options={plan.members.map((member) => ({
                  value: member.id,
                  label: member.displayName,
                }))}
              />
            </label>
            <label>
              Paid by <span>Required when status is Paid</span>
              <SelectControl
                name="paidById"
                defaultValue={cost?.paidById ?? ""}
                includePlaceholderOption
                placeholder="Choose payer"
                options={plan.members.map((member) => ({
                  value: member.id,
                  label: member.displayName,
                }))}
              />
            </label>
            <label>
              Status
              <SelectControl
                name="status"
                defaultValue={cost?.status ?? "planned"}
                options={[
                  { value: "planned", label: "Planned" },
                  { value: "paid", label: "Paid" },
                ]}
              />
            </label>
            <button className="button primary full" disabled={busy}>
              {busy
                ? "Saving…"
                : dialog === "cost-add"
                  ? "Add shared cost"
                  : "Save changes"}{" "}
              <span>→</span>
            </button>
          </form>
        </>
      )}
      {dialog === "cost-delete" && cost && (
        <>
          <span className="eyebrow">REMOVE SHARED COST</span>
          <h2 id="event-dialog-title">Delete “{cost.title}”?</h2>
          <p className="dialog-intro">
            The total and each person’s suggested share will update.
          </p>
          <div className="dialog-actions">
            <button className="button outline" onClick={() => setDialog(null)}>
              Keep cost
            </button>
            <button
              className="button remove-option"
              disabled={busy}
              onClick={() => void deleteCost()}
            >
              {busy ? "Deleting…" : "Delete cost"}
            </button>
          </div>
        </>
      )}
    </>
  );
}
