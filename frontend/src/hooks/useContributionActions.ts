import type { ChangeEvent, FormEvent } from "react";
import type { Contribution, Plan, User } from "../planTypes";
import { API_URL, authFetch } from "../api";

type Dialog =
  | "event"
  | "event-delete"
  | "need-add"
  | "need-edit"
  | "need-delete"
  | "cost-add"
  | "cost-edit"
  | "cost-delete"
  | "contribution-add"
  | "payment"
  | "proof"
  | null;
type Props = {
  plan: Plan;
  user: User;
  notify: (message: string) => void;
  onPlanChange: (plan: Plan) => void;
  setDialog: (dialog: Dialog) => void;
  contributionStatus: "unmarked" | "marked_paid";
  proofFile: File | null;
  setProofFile: (file: File | null) => void;
  removeProof: boolean;
  setRemoveProof: (remove: boolean) => void;
  setPreviewUrl: (url: string) => void;
  setProofView: (value: { dataUrl: string; name?: string } | null) => void;
  setBusy: (busy: boolean) => void;
};
const API = API_URL;
async function send<T>(path: string, body: unknown): Promise<T> {
  const response = await authFetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new Error(
      data.error ?? "Could not save this update. Please try again.",
    );
  return data as T;
}
function toDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Could not read the selected photo."));
    reader.onerror = () =>
      reject(new Error("Could not read the selected photo."));
    reader.readAsDataURL(file);
  });
}
export default function useContributionActions({
  plan,
  user,
  notify,
  onPlanChange,
  setDialog,
  contributionStatus,
  proofFile,
  setProofFile,
  removeProof,
  setRemoveProof,
  setPreviewUrl,
  setProofView,
  setBusy,
}: Props) {
  function applyPlan(result: { plan: Plan }, message: string) {
    onPlanChange(result.plan);
    setDialog(null);
    notify(message);
  }
  async function chooseProof(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      notify("Choose a PNG, JPEG, or WebP photo.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      notify(
        "Keep proof photos under 2 MB. Your payment status has not changed.",
      );
      event.target.value = "";
      return;
    }
    setProofFile(file);
    setRemoveProof(false);
    setPreviewUrl(URL.createObjectURL(file));
  }

  async function saveContribution(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const paymentId = String(form.get("paymentId") ?? "");
    const payerId = String(form.get("payerId") ?? "");
    const recipientId = String(form.get("recipientId") ?? "") || null;
    const amount = Number(form.get("amount"));
    if (!payerId || (recipientId && payerId === recipientId) || !Number.isFinite(amount)) {
      notify(
        recipientId && payerId === recipientId
          ? "Choose a different recipient, or leave it blank for the shared fund."
          : "Choose different payer and recipient members and enter a valid amount.",
      );
      return;
    }
    setBusy(true);
    try {
      const proofDataUrl = proofFile
        ? await toDataUrl(proofFile)
        : removeProof
          ? null
          : undefined;
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/payments`,
        {
          userId: user.id,
          ...(paymentId ? { paymentId } : {}),
          payerId,
          recipientId,
          amount,
          status: contributionStatus,
          proofDataUrl,
          proofImageName: proofFile?.name,
        },
      );
      applyPlan(result, "Payment details are saved for the group.");
      setProofFile(null);
      setPreviewUrl("");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Upload failed. Your payment status was not changed. You can retry.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function viewProof(item: Contribution) {
    setBusy(true);
    try {
      const response = await authFetch(
        `${API}/plans/${plan.id}/payments/${item.id}/proof?viewerId=${encodeURIComponent(user.id)}`,
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error ?? "Could not open the proof photo.");
      setProofView(data as { dataUrl: string; name?: string });
      setDialog("proof");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not open the proof photo.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function verifyPayment(item: Contribution, verified: boolean) {
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/payments/${item.id}/verify`,
        { userId: user.id, verified },
      );
      applyPlan(result, verified ? "Payment proof verified." : "Payment verification removed.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update payment verification.");
    } finally {
      setBusy(false);
    }
  }

  return { chooseProof, saveContribution, viewProof, verifyPayment };
}
