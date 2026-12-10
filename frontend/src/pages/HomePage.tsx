import Brand from "../components/Brand";
import Toast from "../components/Toast";

type Props = {
  signedIn: boolean;
  notice: string;
  onHome: () => void;
  onSignIn: () => void;
  onMakePlan: () => void;
  onSeePlans: () => void;
};

export default function HomePage({
  signedIn,
  notice,
  onHome,
  onSignIn,
  onMakePlan,
  onSeePlans,
}: Props) {
  return (
    <main className="landing">
      <header className="site-header">
        <Brand onClick={onHome} />
        <div className="site-actions">
          <button className="button quiet" onClick={onSignIn}>
            {signedIn ? "My plans" : "Sign in"}
          </button>
          <button className="button primary" onClick={onMakePlan}>
            Make a plan <span>→</span>
          </button>
        </div>
      </header>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">GOOD PLANS START WITH A NOTE</span>
          <h1>
            Make a plan
            <br />
            everyone can <em>say yes to.</em>
          </h1>
          <p>
            Bring the idea, dates, and little details together. Your group makes
            the plan as it goes.
          </p>
          <div className="hero-actions">
            <button className="button primary" onClick={onMakePlan}>
              Create a plan <span>→</span>
            </button>
            <button className="button outline" onClick={onSeePlans}>
              See my plans
            </button>
          </div>
          <div className="hero-note">
            <span className="note-icon">✳</span>
            <span>
              <strong>Plans made together.</strong>
              <br />
              No one has to figure it all out alone.
            </span>
          </div>
        </div>
        <div
          className="hero-art"
          aria-label="An example of a shared group plan"
        >
          <div className="art-sun" />
          <div className="art-wave" />
          <div className="floating-note note-top">
            <span className="note-tag">A DAY OUT</span>
            <strong>
              Beach day,
              <br />
              if we’re all free
            </strong>
            <span className="note-foot">4 dates to check · 8 people</span>
          </div>
          <div className="floating-note note-bottom">
            <span className="avatar-dot">A</span>
            <span>
              <strong>Alex shared a plan</strong>
              <small>Pick every date that works</small>
            </span>
            <span className="tiny-check">✓</span>
          </div>
          <span className="art-sticker">
            together
            <br />
            is the plan
          </span>
        </div>
      </section>
      <section className="landing-bottom">
        <span>FROM “WE SHOULD”</span>
        <span className="line" />
        <span>TO A DAY THAT WORKS</span>
        <span className="line" />
        <span>ONE EASY STEP AT A TIME</span>
      </section>
      {notice && <Toast text={notice} />}
    </main>
  );
}
