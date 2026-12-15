import type { ChangeEvent, FormEvent } from "react";
import type { Contribution, Plan, User } from "../planTypes";
import { authFetch } from "../api";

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
const API = import.meta.env.VITE_API_URL ?? "http://localhost:3001";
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
    const memberId = String(form.get("memberId") ?? "");
    const amount = Number(form.get("amount"));
    if (!memberId || !Number.isFinite(amount)) {
      notify("Choose a person and enter a valid contribution amount.");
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
        `/plans/${plan.id}/contribution`,
        {
          userId: user.id,
          memberId,
          amount,
          status: contributionStatus,
          proofDataUrl,
          proofImageName: proofFile?.name,
        },
      );
      applyPlan(result, "Contribution details are saved for the group.");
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
        `${API}/plans/${plan.id}/contributions/${item.userId}/proof?viewerId=${encodeURIComponent(user.id)}`,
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

  return { chooseProof, saveContribution, viewProof };
}
