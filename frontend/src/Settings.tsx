import { useState, type FormEvent } from "react";
import type { User } from "./planTypes";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";

export default function Settings({
  user,
  onUserChange,
  onDeleteAccount,
  onBack,
  notify,
  openDeleteOnLoad = false,
}: {
  user: User;
  onUserChange: (user: User) => void;
  onDeleteAccount: () => void;
  onBack: () => void;
  notify: (message: string) => void;
  openDeleteOnLoad?: boolean;
}) {
  const [name, setName] = useState(user.displayName);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(openDeleteOnLoad);
  function closeDeleteDialog() {
    if (busy) return;
    setDeleteOpen(false);
    if (window.location.search.includes("delete=1"))
      window.history.replaceState({}, "", "/settings");
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const response = await fetch(`${API}/dev/profile`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, displayName: name }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error ?? "Could not update your profile.");
      onUserChange(data.user as User);
      notify("Your display name has been updated.");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not update your profile.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    try {
      const response = await fetch(`${API}/dev/account/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error ?? "Could not delete this demo account.");
      setDeleteOpen(false);
      onDeleteAccount();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not delete this demo account.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-page">
      <button className="back" onClick={onBack}>
        ← Back to my plans
      </button>
      <div className="settings-heading">
        <span className="eyebrow">YOUR ACCOUNT</span>
        <h1>Settings</h1>
        <p>Update the name your group sees when you make plans.</p>
      </div>
      <div className="settings-grid">
        <form className="settings-card" onSubmit={saveProfile}>
          <div className="settings-card-heading">
            <span className="settings-icon">
              <MenuIcon name="person" />
            </span>
            <div>
              <h2>Profile details</h2>
              <p>Your name appears to people in your plans.</p>
            </div>
          </div>
          <label>
            Display name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
            />
          </label>
          <label>
            Email address
            <input value={user.email} readOnly disabled />
          </label>
          <p className="settings-note">
            Email changes aren’t available in this local demo sign-in.
          </p>
          <button
            className="button primary"
            disabled={busy || name.trim() === user.displayName}
          >
            {busy ? "Saving…" : "Save changes"}
          </button>
        </form>
        <section className="settings-card account-danger">
          <div className="settings-card-heading">
            <span className="settings-icon">
              <MenuIcon name="trash" />
            </span>
            <div>
              <h2>Delete account</h2>
              <p>Remove this demo profile and its TaraPlano data.</p>
            </div>
          </div>
          <p>
            This removes your profile, plan memberships, and plans you
            organized. If another member is in an organized plan, they become
            its organizer.
          </p>
          <button
            className="button remove-option"
            onClick={() => setDeleteOpen(true)}
          >
            Delete demo account
          </button>
        </section>
      </div>
      <p className="settings-prototype">
        TaraPlano currently uses demo sign-in. This does not delete an external
        identity or replace production account deletion.
      </p>
      {deleteOpen && (
        <div
          className="dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDeleteDialog();
          }}
        >
          <section
            className="option-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-title"
          >
            <button
              className="dialog-close"
              aria-label="Close dialog"
              disabled={busy}
              onClick={closeDeleteDialog}
            >
              ×
            </button>
            <span className="eyebrow">ACCOUNT REMOVAL</span>
            <h2 id="delete-account-title">Delete your demo account?</h2>
            <p className="dialog-intro">
              Your profile and plan memberships will be removed. Plans with
              other members will stay available and get a new organizer. This
              can’t be undone.
            </p>
            <div className="dialog-actions">
              <button
                className="button outline"
                disabled={busy}
                onClick={closeDeleteDialog}
              >
                Keep account
              </button>
              <button
                className="button remove-option"
                disabled={busy}
                onClick={() => void deleteAccount()}
              >
                {busy ? "Deleting…" : "Delete account"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}

export function MenuIcon({
  name,
}: {
  name: "home" | "settings" | "logout" | "trash" | "person";
}) {
  const paths = {
    home: (
      <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v11h14V9M9 20v-6h6v6" />
      </>
    ),
    settings: (
      <>
        <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z" />
        <path
          d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.6-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.6 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.7Z"
          transform="translate(-1 -1) scale(.96)"
        />
      </>
    ),
    logout: (
      <>
        <path d="M10 17l5-5-5-5M15 12H3" />
        <path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" />
      </>
    ),
    trash: (
      <>
        <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
      </>
    ),
    person: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
  };
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
