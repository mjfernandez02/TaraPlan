import type { Dispatch, FormEvent, SetStateAction } from "react";
import type {
  Contribution,
  Plan,
  PlanCost,
  PlanNeed,
  User,
} from "../planTypes";
import useContributionActions from "./useContributionActions";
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
  onDelete: () => void;
  dialog: Dialog;
  setDialog: (dialog: Dialog) => void;
  need: PlanNeed | null;
  setNeed: (need: PlanNeed | null) => void;
  cost: PlanCost | null;
  setCost: (cost: PlanCost | null) => void;
  setContribution: (item: Contribution | null) => void;
  contributionStatus: "unmarked" | "marked_paid";
  setContributionStatus: Dispatch<SetStateAction<"unmarked" | "marked_paid">>;
  proofFile: File | null;
  setProofFile: (file: File | null) => void;
  removeProof: boolean;
  setRemoveProof: (remove: boolean) => void;
  setPreviewUrl: (url: string) => void;
  setProofView: (value: { dataUrl: string; name?: string } | null) => void;
  eventTime: string;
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

export default function useEventActions({
  plan,
  user,
  notify,
  onPlanChange,
  onDelete,
  dialog,
  setDialog,
  need,
  setNeed,
  cost,
  setCost,
  setContribution,
  contributionStatus,
  setContributionStatus,
  proofFile,
  setProofFile,
  removeProof,
  setRemoveProof,
  setPreviewUrl,
  setProofView,
  eventTime,
  setBusy,
}: Props) {
  function applyPlan(result: { plan: Plan }, message: string) {
    onPlanChange(result.plan);
    setDialog(null);
    notify(message);
  }
  function openNeed(next: Dialog, item?: PlanNeed) {
    setNeed(item ?? null);
    setDialog(next);
  }
  function openCost(next: Dialog, item?: PlanCost) {
    setCost(item ?? null);
    setDialog(next);
  }
  function openPayment(item: Contribution) {
    setContribution(item);
    setContributionStatus(item.status);
    setProofFile(null);
    setRemoveProof(false);
    setPreviewUrl("");
    setDialog("payment");
  }

  function openAddContribution() {
    setContribution(null);
    setContributionStatus("unmarked");
    setProofFile(null);
    setRemoveProof(false);
    setPreviewUrl("");
    setDialog("contribution-add");
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/event/edit`,
        {
          userId: user.id,
          eventTime,
          eventLocation: form.get("eventLocation"),
        },
      );
      applyPlan(result, "Event details updated.");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not update event details.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteEvent() {
    setBusy(true);
    try {
      await send<{ deleted: boolean }>(`/plans/${plan.id}/delete`, {
        userId: user.id,
      });
      setDialog(null);
      onDelete();
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not delete this event. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveNeed(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      userId: user.id,
      title: form.get("title"),
      details: form.get("details"),
      responsibleId: form.get("responsibleId"),
      status: form.get("status"),
    };
    const path =
      dialog === "need-edit" && need
        ? `/plans/${plan.id}/needs/${need.id}/edit`
        : `/plans/${plan.id}/needs`;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(path, payload);
      applyPlan(
        result,
        dialog === "need-edit"
          ? "Checklist item updated."
          : "Checklist item added.",
      );
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not save the checklist item.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteNeed() {
    if (!need) return;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/needs/${need.id}/delete`,
        { userId: user.id },
      );
      applyPlan(result, "Checklist item removed.");
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "Could not remove this checklist item.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveCost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      userId: user.id,
      title: form.get("title"),
      amount: Number(form.get("amount")),
      responsibleId: form.get("responsibleId"),
      paidById: form.get("paidById"),
      status: form.get("status"),
    };
    const path =
      dialog === "cost-edit" && cost
        ? `/plans/${plan.id}/costs/${cost.id}/edit`
        : `/plans/${plan.id}/costs`;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(path, payload);
      applyPlan(
        result,
        dialog === "cost-edit" ? "Shared cost updated." : "Shared cost added.",
      );
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not save this cost.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function deleteCost() {
    if (!cost) return;
    setBusy(true);
    try {
      const result = await send<{ plan: Plan }>(
        `/plans/${plan.id}/costs/${cost.id}/delete`,
        { userId: user.id },
      );
      applyPlan(result, "Shared cost removed.");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Could not remove this cost.",
      );
    } finally {
      setBusy(false);
    }
  }

  const contributionActions = useContributionActions({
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
  });

  return {
    openNeed,
    openCost,
    openPayment,
    openAddContribution,
    saveEvent,
    deleteEvent,
    saveNeed,
    deleteNeed,
    saveCost,
    deleteCost,
    ...contributionActions,
  };
}
