import { useState } from "react";
import { postJson, request } from "../api";
import type { Plan, User } from "../planTypes";

export default function PlanMembers({
  plan,
  user,
  onPlanChange,
  onLeave,
  notify,
}: {
  plan: Plan;
  user: User;
  onPlanChange: (plan: Plan) => void;
  onLeave: () => void;
  notify: (message: string) => void;
}) {
  const [memberToRemove, setMemberToRemove] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [busy, setBusy] = useState(false);
  const isOwner = plan.ownerId === user.id;

  async function removeMember() {
    if (!memberToRemove) return;
    setBusy(true);
    try {
      const result = await request<{ plan: Plan }>(
        `/plans/${plan.id}/members/${memberToRemove.id}/remove`,
        postJson({ userId: user.id }),
      );
      onPlanChange(result.plan);
      notify(`${memberToRemove.name} was removed from the plan.`);
      setMemberToRemove(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not remove this member.");
    } finally {
      setBusy(false);
    }
  }

  async function leavePlan() {
    setBusy(true);
    try {
      await request<{ left: boolean }>(
        `/plans/${plan.id}/leave`,
        postJson({ userId: user.id }),
      );
      setConfirmLeave(false);
      onLeave();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not leave this plan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section
        className="section-card plan-members"
        aria-labelledby="plan-members-heading"
      >
        <div className="section-heading">
          <div>
            <span className="eyebrow">PLAN MEMBERS</span>
            <h2 id="plan-members-heading">Who’s in</h2>
          </div>
          <span className="muted">
            {plan.members.length} {plan.members.length === 1 ? "person" : "people"}
          </span>
        </div>
        <ul className="plan-member-list">
          {plan.members.map((member) => (
            <li key={member.id}>
              <span className="plan-member-name">
                <strong>{member.displayName}</strong>
                {member.id === plan.ownerId && <small>Organizer</small>}
                {member.id === user.id && <small>You</small>}
              </span>
              {isOwner && member.id !== plan.ownerId && (
                <button
                  className="text-button danger"
                  disabled={busy}
                  onClick={() =>
                    setMemberToRemove({ id: member.id, name: member.displayName })
                  }
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
        {isOwner ? (
          <p className="plan-members-note">You’re the organizer. Organizer ownership can’t be transferred yet.</p>
        ) : (
          <button
            className="text-button danger plan-leave-button"
            disabled={busy}
            onClick={() => setConfirmLeave(true)}
          >
            Leave this plan
          </button>
        )}
      </section>

      {(memberToRemove || confirmLeave) && (
        <div
          className="dialog-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) {
              setMemberToRemove(null);
              setConfirmLeave(false);
            }
          }}
        >
          <section
            className="option-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-dialog-title"
          >
            <button
              className="dialog-close"
              aria-label="Close"
              disabled={busy}
              onClick={() => {
                setMemberToRemove(null);
                setConfirmLeave(false);
              }}
            >
              ×
            </button>
            <span className="eyebrow">PLAN MEMBERSHIP</span>
            <h2 id="member-dialog-title">{confirmLeave ? "Leave this plan?" : `Remove ${memberToRemove?.name}?`}</h2>
            <p className="dialog-description">
              Their availability, votes, contribution, and proof photo will be
              removed. Shared options, needs, and costs they created will stay
              with the organizer.
            </p>
            <div className="plan-members-dialog-actions">
              <button
                className="button outline"
                disabled={busy}
                onClick={() => {
                  setMemberToRemove(null);
                  setConfirmLeave(false);
                }}
              >
                Keep membership
              </button>
              <button
                className="button danger-button"
                disabled={busy}
                onClick={confirmLeave ? leavePlan : removeMember}
              >
                {busy ? "Please wait…" : confirmLeave ? "Leave plan" : "Remove member"}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
