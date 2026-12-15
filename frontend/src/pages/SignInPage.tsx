import type { FormEvent } from "react";
import Brand from "../components/Brand";
import Toast from "../components/Toast";

type Props = {
  loading: boolean;
  notice: string;
  onSignIn: (event: FormEvent<HTMLFormElement>) => void;
  onHome: () => void;
};

export default function SignInPage({
  loading,
  notice,
  onSignIn,
  onHome,
}: Props) {
  return (
    <main className="auth-screen">
      <Brand onClick={onHome} />
      <section className="auth-card">
        <span className="eyebrow">A LITTLE PLANNING GOES A LONG WAY</span>
        <h1>Welcome to TaraPlano</h1>
        <p>Sign in to create a plan or respond to your friend’s invitation.</p>
        <form onSubmit={onSignIn}>
          <label>
            Your name
            <input
              name="name"
              placeholder="e.g. Alex Rivera"
              required
              minLength={2}
              autoComplete="name"
            />
          </label>
          <label>
            Email address
            <input
              name="email"
              type="email"
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
          </label>
          <button className="button primary full" disabled={loading}>
            {loading ? "Sending link…" : "Email me a sign-in link"} <span>→</span>
          </button>
        </form>
        <small>
          We’ll email you a secure, one-time link. No password needed.
        </small>
      </section>
      {notice && <Toast text={notice} />}
    </main>
  );
}
