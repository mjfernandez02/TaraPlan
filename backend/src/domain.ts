import type { FastifyRequest } from "fastify";

export type User = { id: string; displayName: string; email: string };
export type PlanResponse = "joined" | "declined";
export type PlanOption = {
  id: string;
  title: string;
  description: string;
  location: string;
  estimatedCostPerPerson?: number;
  createdById: string;
  createdAt: string;
};
export type NeedStatus = "needed" | "offered" | "covered";
export type NeedItem = {
  id: string;
  title: string;
  details: string;
  responsibleId?: string;
  status: NeedStatus;
  createdById: string;
  createdAt: string;
};
export type CostItem = {
  id: string;
  title: string;
  amount: number;
  responsibleId?: string;
  paidById?: string;
  responsibleName?: string;
  paidByName?: string;
  createdById: string;
  createdAt: string;
};
export type Contribution = {
  amount: number;
  status: "unmarked" | "marked_paid";
  proofImageName?: string;
  proofDataUrl?: string;
  updatedAt: string;
};
export type SettlementPayment = {
  id: string;
  payerId: string;
  recipientId: string | null;
  payerName?: string;
  recipientName?: string;
  amount: number;
  status: "unmarked" | "marked_paid";
  verifiedAt?: string;
  verifiedById?: string;
  proofImageName?: string;
  proofDataUrl?: string;
  updatedAt: string;
};
export type Plan = {
  id: string;
  title: string;
  note: string;
  dateMode: "poll" | "fixed";
  dates: string[];
  fixedDate?: string;
  votingDeadline?: string;
  createdAt: string;
  ownerId: string;
  inviteToken: string;
  memberIds: string[];
  responses: Map<string, PlanResponse>;
  availability: Map<string, Set<string>>;
  timeAvailability: Map<string, Set<string>>;
  timeSuggestions: string[];
  timeSuggestionDetails?: {
    time: string;
    suggestedById: string;
    suggestedByName: string;
  }[];
  options: PlanOption[];
  optionVotes: Map<string, string>;
  finalizedAt?: string;
  finalDate?: string;
  finalOptionId?: string;
  eventTime?: string;
  eventLocation?: string;
  needs: NeedItem[];
  costs: CostItem[];
  contributions: Map<string, Contribution>;
  payments: Map<string, SettlementPayment>;
};

export const users = new Map<string, User>();
export const emailIndex = new Map<string, string>();
export const plans = new Map<string, Plan>();

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function publicPlan(
  plan: Plan,
  viewerId?: string,
  includeInviteToken = false,
) {
  return {
    id: plan.id,
    title: plan.title,
    note: plan.note,
    dateMode: plan.dateMode,
    dates: plan.dateMode === "poll" ? plan.dates : [],
    fixedDate: plan.fixedDate,
    votingDeadline: plan.votingDeadline,
    createdAt: plan.createdAt,
    ownerId: plan.ownerId,
    ownerName: users.get(plan.ownerId)?.displayName ?? "Plan organizer",
    joinedCount: plan.memberIds.length,
    availabilityReplyCount: plan.availability.size,
    optionVoteReplyCount: plan.optionVotes.size,
    options: plan.options.map((option) => ({
      ...option,
      createdByName:
        users.get(option.createdById)?.displayName ?? "Group member",
      voteCount: [...plan.optionVotes.values()].filter(
        (optionId) => optionId === option.id,
      ).length,
      myVote: viewerId ? plan.optionVotes.get(viewerId) === option.id : false,
    })),
    members: plan.memberIds
      .map((id) => users.get(id))
      .filter((user): user is User => Boolean(user))
      .map(({ id, displayName }) => ({ id, displayName })),
    finalizedAt: plan.finalizedAt,
    finalDate: plan.finalDate,
    finalOptionId: plan.finalOptionId,
    eventTime: plan.eventTime,
    eventLocation: plan.eventLocation,
    selectedOption: (() => {
      const option = plan.options.find(
        (item) => item.id === plan.finalOptionId,
      );
      return option
        ? {
            ...option,
            createdByName:
              users.get(option.createdById)?.displayName ?? "Group member",
            voteCount: [...plan.optionVotes.values()].filter(
              (optionId) => optionId === option.id,
            ).length,
            myVote: viewerId
              ? plan.optionVotes.get(viewerId) === option.id
              : false,
          }
        : undefined;
    })(),
    needs: plan.needs.map((item) => ({
      ...item,
      createdByName: users.get(item.createdById)?.displayName ?? "Group member",
      responsibleName: item.responsibleId
        ? users.get(item.responsibleId)?.displayName
        : undefined,
    })),
    costs: plan.costs.map((item) => ({
      ...item,
      createdByName: users.get(item.createdById)?.displayName ?? "Group member",
      responsibleName: item.responsibleName ?? (item.responsibleId
        ? users.get(item.responsibleId)?.displayName
        : undefined),
      paidByName: item.paidByName ?? (item.paidById
        ? users.get(item.paidById)?.displayName
        : undefined),
    })),
    contributions: [...plan.contributions.entries()]
      .filter(([userId]) => plan.memberIds.includes(userId))
      .map(([userId, contribution]) => ({
        userId,
        displayName: users.get(userId)?.displayName ?? "Group member",
        amount: contribution.amount,
        status: contribution.status,
        proofImageName: contribution.proofImageName,
        updatedAt: contribution.updatedAt,
      })),
    payments: [...plan.payments.values()].map((payment) => ({
      id: payment.id,
      payerId: payment.payerId,
      payerName: payment.payerName ?? users.get(payment.payerId)?.displayName ?? "Group member",
      recipientId: payment.recipientId,
      recipientName: payment.recipientName ?? (payment.recipientId ? users.get(payment.recipientId)?.displayName : undefined) ?? "Shared fund",
      amount: payment.amount,
      status: payment.status,
      ...(payment.verifiedAt ? { verifiedAt: payment.verifiedAt } : {}),
      ...(payment.verifiedById ? { verifiedById: payment.verifiedById } : {}),
      ...(payment.proofImageName ? { proofImageName: payment.proofImageName } : {}),
      updatedAt: payment.updatedAt,
    })),
    settlement: calculateSettlement(plan),
    inviteToken: includeInviteToken ? plan.inviteToken : undefined,
    viewerResponse: viewerId
      ? (plan.responses.get(viewerId) ??
        (plan.memberIds.includes(viewerId) ? "joined" : "pending"))
      : undefined,
    availabilityCounts: plan.dates.map((date) => ({
      date,
      count: [...plan.availability.values()].filter((dates) => dates.has(date))
        .length,
    })),
    timeSuggestions: plan.timeSuggestions,
    timeSuggestionDetails: plan.timeSuggestionDetails,
    timeAvailabilityCounts: plan.timeSuggestions.map((time) => ({
      time,
      count: [...plan.timeAvailability.values()].filter((times) =>
        times.has(time),
      ).length,
    })),
    myAvailability: viewerId
      ? [...(plan.availability.get(viewerId) ?? [])]
      : undefined,
    myTimeAvailability: viewerId
      ? [...(plan.timeAvailability.get(viewerId) ?? [])]
      : undefined,
  };
}

/** Splits all shared costs evenly and subtracts only planner-verified reimbursements. */
export function calculateSettlement(plan: Plan) {
  const memberIds = plan.memberIds;
  const paidCostCents = plan.costs
    .reduce((sum, item) => sum + Math.round(item.amount * 100), 0);
  const shares = new Map(memberIds.map((id) => [id, 0]));
  if (memberIds.length) {
    const baseShare = Math.floor(paidCostCents / memberIds.length);
    let remainder = paidCostCents - baseShare * memberIds.length;
    for (const id of memberIds) {
      shares.set(id, baseShare + (remainder-- > 0 ? 1 : 0));
    }
  }
  const balances = new Map(memberIds.map((id) => [id, -(shares.get(id) ?? 0)]));
  for (const cost of plan.costs) {
    const payerId = cost.paidById && balances.has(cost.paidById)
      ? cost.paidById
      : plan.ownerId;
    if (balances.has(payerId))
      balances.set(payerId, (balances.get(payerId) ?? 0) + Math.round(cost.amount * 100));
  }
  for (const payment of plan.payments.values()) {
    if (payment.status !== "marked_paid" || !payment.verifiedAt) continue;
    // A shared-fund payment has no named member to reimburse, so it stays out
    // of the person-to-person settlement calculation.
    if (!payment.recipientId) continue;
    const cents = Math.round(payment.amount * 100);
    if (balances.has(payment.payerId)) balances.set(payment.payerId, (balances.get(payment.payerId) ?? 0) + cents);
    if (payment.recipientId && balances.has(payment.recipientId))
      balances.set(payment.recipientId, (balances.get(payment.recipientId) ?? 0) - cents);
  }
  const debtors = [...balances.entries()].filter(([, value]) => value < 0).map(([id, value]) => ({ id, cents: -value }));
  const creditors = [...balances.entries()].filter(([, value]) => value > 0).map(([id, value]) => ({ id, cents: value }));
  const transfers: { payerId: string; recipientId: string; amount: number }[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex]!;
    const creditor = creditors[creditorIndex]!;
    const amount = Math.min(debtor.cents, creditor.cents);
    if (amount > 0) transfers.push({ payerId: debtor.id, recipientId: creditor.id, amount: amount / 100 });
    debtor.cents -= amount;
    creditor.cents -= amount;
    if (debtor.cents === 0) debtorIndex++;
    if (creditor.cents === 0) creditorIndex++;
  }
  return {
    paidCostTotal: paidCostCents / 100,
    memberShares: [...shares.entries()].map(([userId, cents]) => ({ userId, amount: cents / 100 })),
    balances: [...balances.entries()].map(([userId, cents]) => ({ userId, amount: cents / 100 })),
    suggestedTransfers: transfers,
  };
}

export function bodyOf<T>(request: FastifyRequest): T {
  return request.body as T;
}
export function getUser(userId: unknown): User | undefined {
  return typeof userId === "string" ? users.get(userId) : undefined;
}

/** Removes one non-organizer and clears that member’s private participation data. */
export function removePlanMemberFromMemory(plan: Plan, memberId: string) {
  if (memberId === plan.ownerId || !plan.memberIds.includes(memberId)) return false;
  plan.responses.set(memberId, "declined");
  plan.memberIds = plan.memberIds.filter((id) => id !== memberId);
  plan.availability.delete(memberId);
  plan.timeAvailability.delete(memberId);
  plan.optionVotes.delete(memberId);
  plan.contributions.delete(memberId);
  for (const [paymentId, payment] of plan.payments)
    if (payment.payerId === memberId || payment.recipientId === memberId)
      plan.payments.delete(paymentId);
  for (const option of plan.options)
    if (option.createdById === memberId) option.createdById = plan.ownerId;
  for (const item of plan.needs) {
    if (item.createdById === memberId) item.createdById = plan.ownerId;
    if (item.responsibleId === memberId) delete item.responsibleId;
  }
  for (const item of plan.costs) {
    if (item.createdById === memberId) item.createdById = plan.ownerId;
    if (item.responsibleId === memberId) delete item.responsibleId;
    if (item.paidById === memberId) delete item.paidById;
  }
  return true;
}
