import type { FormEvent } from "react";
import type { Plan, PlanCost, PlanNeed } from "../planTypes";
type Dialog = "need-add" | "need-edit" | "need-delete" | "cost-add" | "cost-edit" | "cost-delete" | null;
type Props = { dialog: Dialog; setDialog: (dialog: Dialog | null) => void; busy: boolean; plan: Plan; need: PlanNeed | null; cost: PlanCost | null; saveNeed: (event: FormEvent<HTMLFormElement>) => void; deleteNeed: () => void; saveCost: (event: FormEvent<HTMLFormElement>) => void; deleteCost: () => void };
export default function NeedCostDialogs({ dialog, setDialog, busy, plan, need, cost, saveNeed, deleteNeed, saveCost, deleteCost }: Props) {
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
                      placeholder="e.g. Cooler and ice"
                    />
                  </label>
                  <label>
                    Details <span>Optional</span>
                    <textarea
                      name="details"
                      maxLength={300}
                      rows={2}
                      defaultValue={need?.details ?? ""}
                      placeholder="Add useful details or a quantity"
                    />
                  </label>
                  <label>
                    Person responsible
                    <select
                      name="responsibleId"
                      defaultValue={need?.responsibleId ?? ""}
                    >
                      <option value="">Choose a group member (optional)</option>
                      {plan.members.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select
                      name="status"
                      defaultValue={need?.status ?? "needed"}
                    >
                      <option value="needed">Needed</option>
                      <option value="offered">Offered</option>
                      <option value="covered">Covered</option>
                    </select>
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
                  The item and its assigned person will be removed from this
                  event.
                </p>
                <div className="dialog-actions">
                  <button
                    className="button outline"
                    onClick={() => setDialog(null)}
                  >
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
                      placeholder="0.00"
                    />
                  </label>
                  <label>
                    Person responsible
                    <select
                      name="responsibleId"
                      defaultValue={cost?.responsibleId ?? ""}
                    >
                      <option value="">Choose a group member (optional)</option>
                      {plan.members.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.displayName}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cost status
                    <select
                      name="status"
                      defaultValue={cost?.status ?? "planned"}
                    >
                      <option value="planned">Not paid</option>
                      <option value="paid">Paid</option>
                    </select>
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
                  <button
                    className="button outline"
                    onClick={() => setDialog(null)}
                  >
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
