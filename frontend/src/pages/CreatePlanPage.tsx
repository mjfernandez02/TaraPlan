import type { FormEvent } from "react";
import DateModeFields from "../components/DateModeFields";

type Props = {
  heading: string;
  loading: boolean;
  onBack: () => void;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
};

export default function CreatePlanPage({
  heading,
  loading,
  onBack,
  onCreate,
}: Props) {
  return (
    <>
      <button className="back" onClick={onBack}>
        ← Back to my plans
      </button>
      <div className="form-layout">
        <section className="form-intro">
          <span className="eyebrow">A PLAN TAKES SHAPE TOGETHER</span>
          <h1>{heading}</h1>
          <p>
            Start with what you know. You can sort out the rest with everyone
            you invite.
          </p>
          <div className="form-aside">
            <span>01</span>
            <p>
              <strong>Keep it simple.</strong>
              <br />
              Name the idea, then find a date together on the shared calendar.
            </p>
          </div>
        </section>
        <form className="plan-form" onSubmit={onCreate}>
          <label>
            What are you planning?
            <input
              name="title"
              required
              minLength={3}
              maxLength={100}
              placeholder="e.g. A free day we can all say yes to"
            />
          </label>
          <label>
            A note for your group <span className="optional">Optional</span>
            <textarea
              name="note"
              maxLength={500}
              rows={3}
              placeholder="Any context, ideas, or things to keep in mind?"
            />
          </label>
          <DateModeFields />
          <button className="button primary full" disabled={loading}>
            {loading ? "Making your plan…" : "Create plan"} <span>→</span>
          </button>
          <p className="form-privacy">
            TaraPlan helps your group decide. It doesn’t collect or move money.
          </p>
        </form>
      </div>
    </>
  );
}
