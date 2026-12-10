import type { Plan } from "./planTypes";

export async function shareInvite(
  plan: Plan,
  notify: (message: string) => void,
) {
  const token = plan.inviteToken;
  if (!token) {
    notify("Open this plan again to refresh its invite link.");
    return;
  }
  const url = `${window.location.origin}/invite/${token}`;
  try {
    await navigator.clipboard.writeText(url);
    notify("Invite link copied. Send it to your group.");
  } catch {
    window.prompt("Copy and share this invitation link:", url);
  }
}
