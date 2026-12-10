import type { Dispatch, SetStateAction } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { Contribution } from "../planTypes";
type Props = {
  dialog: "payment" | "proof" | null;
  contribution: Contribution | null;
  contributionStatus: "unmarked" | "marked_paid";
  setContributionStatus: Dispatch<SetStateAction<"unmarked" | "marked_paid">>;
  previewUrl: string;
  removeProof: boolean;
  setRemoveProof: (remove: boolean) => void;
  proofView: { dataUrl: string; name?: string } | null;
  perPerson: number;
  php: (amount: number) => string;
  busy: boolean;
  chooseProof: (event: ChangeEvent<HTMLInputElement>) => void;
  saveContribution: (event: FormEvent<HTMLFormElement>) => void;
};
export default function ContributionDialogs({
  dialog,
  contribution,
  contributionStatus,
  setContributionStatus,
  previewUrl,
  removeProof,
  setRemoveProof,
  proofView,
  perPerson,
  php,
  busy,
  chooseProof,
  saveContribution,
}: Props) {
  return (
    <>
      {dialog === "payment" && contribution && (
        <>
          <span className="eyebrow">YOUR GROUP CONTRIBUTION</span>
          <h2 id="event-dialog-title">Update your payment</h2>
          <p className="dialog-intro">
            Your suggested share is {php(perPerson)}. Your group can see this
            status and photo; TaraPlan does not verify transfers.
          </p>
          <form className="option-form" onSubmit={saveContribution}>
            <label>
              Payment status
              <select
                value={contributionStatus}
                onChange={(event) =>
                  setContributionStatus(
                    event.target.value as "unmarked" | "marked_paid",
                  )
                }
              >
                <option value="unmarked">Not marked paid</option>
                <option value="marked_paid">Marked paid</option>
              </select>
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
            {!previewUrl && contribution.proofImageName && !removeProof && (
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
            <p className="field-help">
              PNG, JPEG, or WebP · up to 2 MB. If upload fails, your current
              status stays unchanged and you can retry.
            </p>
            <button className="button primary full" disabled={busy}>
              {busy ? "Saving update…" : "Save payment update"} <span>→</span>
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
            This photo was shared by a group member. TaraPlan does not verify
            payments.
          </p>
        </>
      )}
    </>
  );
}
