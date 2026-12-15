import type { Dispatch, SetStateAction } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { Contribution, Plan } from "../planTypes";
import InfoHint from "./InfoHint";
import SelectControl from "./SelectControl";

type Dialog = "contribution-add" | "payment" | "proof" | null;
type Props = {
  dialog: Dialog;
  plan: Plan;
  userId: string;
  contribution: Contribution | null;
  contributionStatus: "unmarked" | "marked_paid";
  setContributionStatus: Dispatch<SetStateAction<"unmarked" | "marked_paid">>;
  previewUrl: string;
  removeProof: boolean;
  setRemoveProof: (remove: boolean) => void;
  proofView: { dataUrl: string; name?: string } | null;
  busy: boolean;
  chooseProof: (event: ChangeEvent<HTMLInputElement>) => void;
  saveContribution: (event: FormEvent<HTMLFormElement>) => void;
};

export default function ContributionDialogs({
  dialog,
  plan,
  userId,
  contribution,
  contributionStatus,
  setContributionStatus,
  previewUrl,
  removeProof,
  setRemoveProof,
  proofView,
  busy,
  chooseProof,
  saveContribution,
}: Props) {
  const unassignedMembers = plan.members.filter(
    (member) =>
      !plan.contributions.some((item) => item.userId === member.id) &&
      (userId === plan.ownerId || member.id === userId),
  );

  return (
    <>
      {(dialog === "contribution-add" || dialog === "payment") && (
        <>
          <span className="eyebrow">GROUP CONTRIBUTION</span>
          <h2 id="event-dialog-title">
            {dialog === "contribution-add"
              ? "Add a person"
              : `Edit ${contribution?.displayName ?? "contribution"}`}
            <InfoHint>
              Record the amount this person will pay, their status, and optional
              proof. Proof photos can be PNG, JPEG, or WebP up to 2 MB. TaraPlano
              records updates but does not verify payments.
            </InfoHint>
          </h2>
          <form className="option-form" onSubmit={saveContribution}>
            {dialog === "contribution-add" ? (
              <label>
                Person
                <SelectControl
                  name="memberId"
                  required
                  placeholder="Pick a person"
                  options={unassignedMembers.map((member) => ({
                    value: member.id,
                    label: member.displayName,
                  }))}
                />
              </label>
            ) : (
              <input
                type="hidden"
                name="memberId"
                value={contribution?.userId ?? ""}
              />
            )}
            {dialog === "contribution-add" &&
              unassignedMembers.length === 0 && (
                <p className="soft-warning">
                  Everyone in the group already has a contribution.
                </p>
              )}
            <label>
              Amount to pay (PHP)
              <input
                name="amount"
                type="number"
                min="0"
                max="100000000"
                step="0.01"
                required
                defaultValue={contribution?.amount ?? ""}
                placeholder="e.g. 1000"
              />
            </label>
            <label>
              Payment status
              <SelectControl
                value={contributionStatus}
                onChange={(value) =>
                  setContributionStatus(value as "unmarked" | "marked_paid")
                }
                options={[
                  { value: "unmarked", label: "Not marked paid" },
                  { value: "marked_paid", label: "Marked paid" },
                ]}
              />
            </label>
            <label>
              Proof photo <span>Optional</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void chooseProof(event)}
              />
            </label>
            {previewUrl && (
              <img
                className="proof-preview"
                src={previewUrl}
                alt="Selected payment proof preview"
              />
            )}
            {!previewUrl && contribution?.proofImageName && !removeProof && (
              <div className="existing-proof">
                <span>{contribution.proofImageName}</span>
                <button type="button" onClick={() => setRemoveProof(true)}>
                  Remove photo
                </button>
              </div>
            )}
            {removeProof && (
              <p className="soft-warning">
                The current proof photo will be removed when you save.
              </p>
            )}
            <button
              className="button primary full"
              disabled={
                busy ||
                (dialog === "contribution-add" &&
                  unassignedMembers.length === 0)
              }
            >
              {busy
                ? "Saving…"
                : dialog === "contribution-add"
                  ? "Add person"
                  : "Save contribution"}
            </button>
          </form>
        </>
      )}
      {dialog === "proof" && proofView && (
        <>
          <span className="eyebrow">
            PAYMENT UPDATE · {proofView.name ?? "PROOF PHOTO"}
          </span>
          <h2 id="event-dialog-title">Payment proof</h2>
          <img
            className="proof-view"
            src={proofView.dataUrl}
            alt="Proof photo shared by a group member"
          />
          <p className="dialog-intro">
            This photo was shared by a group member. TaraPlano does not verify
            payments.
          </p>
        </>
      )}
    </>
  );
}
