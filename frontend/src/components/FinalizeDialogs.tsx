import type { PlanOption } from "../planTypes";

type Props = {
  confirmDialog: boolean;
  setConfirmDialog: (open: boolean) => void;
  date: string;
  option: PlanOption | undefined;
  time: string;
  busy: boolean;
  finalize: () => void;
  formatDate: (date: string) => string;
};

export default function FinalizeDialogs({
  confirmDialog,
  setConfirmDialog,
  date,
  option,
  time,
  busy,
  finalize,
  formatDate,
}: Props) {
  return (
    <>
      {confirmDialog && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setConfirmDialog(false);
          }}
        >
          <section
            className="option-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="final-confirm-title"
          >
            <button
              className="dialog-close"
              aria-label="Close dialog"
              onClick={() => setConfirmDialog(false)}
            >
              x
            </button>
            <span className="eyebrow">ONE LAST LOOK</span>
            <h2 id="final-confirm-title">Finalize this plan?</h2>
            <div className="final-preview">
              <strong>{date ? formatDate(date) : "Choose a date"}</strong>
              {option && <span>{option.title}</span>}
              {time && <span>{time}</span>}
            </div>
            <p className="dialog-intro">
              This creates the shared event page. You can still edit its
              location and time there.
            </p>
            <div className="dialog-actions">
              <button
                className="button outline"
                onClick={() => setConfirmDialog(false)}
              >
                Keep planning
              </button>
              <button
                className="button primary"
                disabled={busy}
                onClick={() => void finalize()}
              >
                {busy ? "Finalizing..." : "Confirm plan"} <span>→</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
