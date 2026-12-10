import type { PlanOption } from "../planTypes";
type Props = {
  timeDialog: boolean;
  setTimeDialog: (open: boolean) => void;
  confirmDialog: boolean;
  setConfirmDialog: (open: boolean) => void;
  hour: string;
  setHour: (value: string) => void;
  minute: string;
  setMinute: (value: string) => void;
  period: string;
  setPeriod: (value: string) => void;
  setTime: (value: string) => void;
  date: string;
  option: PlanOption | undefined;
  time: string;
  busy: boolean;
  finalize: () => void;
  formatDate: (date: string) => string;
};
export default function FinalizeDialogs({
  timeDialog,
  setTimeDialog,
  confirmDialog,
  setConfirmDialog,
  hour,
  setHour,
  minute,
  setMinute,
  period,
  setPeriod,
  setTime,
  date,
  option,
  time,
  busy,
  finalize,
  formatDate,
}: Props) {
  return (
    <>
      {timeDialog && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTimeDialog(false);
          }}
        >
          <section
            className="option-dialog time-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="time-dialog-title"
          >
            <button
              className="dialog-close"
              aria-label="Close dialog"
              onClick={() => setTimeDialog(false)}
            >
              ×
            </button>
            <span className="eyebrow">EVENT DETAILS</span>
            <h2 id="time-dialog-title">Choose a start time</h2>
            <p className="dialog-intro">
              Add the time now, or leave it for the group to decide later.
            </p>
            <div className="time-input-row">
              <label>
                Hour
                <select
                  value={hour}
                  onChange={(event) => setHour(event.target.value)}
                >
                  {Array.from({ length: 12 }, (_, index) =>
                    String(index + 1).padStart(2, "0"),
                  ).map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <span className="time-separator" aria-hidden="true">:</span>
              <label>
                Minute
                <select
                  value={minute}
                  onChange={(event) => setMinute(event.target.value)}
                >
                  {["00", "15", "30", "45"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <div className="period-field">
                <span>Period</span>
                <div className="period-switch" role="group" aria-label="AM or PM">
                  <button
                    className={period === "AM" ? "active" : ""}
                    onClick={() => setPeriod("AM")}
                  >
                    AM
                  </button>
                  <button
                    className={period === "PM" ? "active" : ""}
                    onClick={() => setPeriod("PM")}
                  >
                    PM
                  </button>
                </div>
              </div>
            </div>
            <div className="dialog-actions">
              <button
                className="button quiet"
                onClick={() => {
                  setTime("");
                  setTimeDialog(false);
                }}
              >
                Leave undecided
              </button>
              <button
                className="button primary"
                onClick={() => {
                  setTime(`${hour}:${minute} ${period}`);
                  setTimeDialog(false);
                }}
              >
                Use this time
              </button>
            </div>
          </section>
        </div>
      )}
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
              ×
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
                {busy ? "Finalizing…" : "Confirm plan"} <span>→</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
