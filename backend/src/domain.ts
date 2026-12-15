import type { FastifyRequest } from "fastify";

export type User = { id: string; displayName: string; email: string };
export type Group = {
  id: string;
  name: string;
  currency: string;
  inviteCode: string;
  ownerId: string;
  memberIds: string[];
  createdAt: string;
};
export type Expense = {
  id: string;
  groupId: string;
  note: string;
  amountCentavos: number;
  paidBy: string;
  createdAt: string;
  shares: { userId: string; amountCentavos: number }[];
};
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
  status?: "planned" | "paid";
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
};

export const users = new Map<string, User>();
export const emailIndex = new Map<string, string>();
export const groups = new Map<string, Group>();
export const expenses: Expense[] = [];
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
      responsibleName: item.responsibleId
        ? users.get(item.responsibleId)?.displayName
        : undefined,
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

export function bodyOf<T>(request: FastifyRequest): T {
  return request.body as T;
}
export function getUser(userId: unknown): User | undefined {
  return typeof userId === "string" ? users.get(userId) : undefined;
}
export function groupMembers(group: Group) {
  return group.memberIds
    .map((id) => users.get(id))
    .filter((user): user is User => Boolean(user));
}
export function publicGroup(group: Group) {
  return {
    id: group.id,
    name: group.name,
    currency: group.currency,
    inviteCode: group.inviteCode,
    members: groupMembers(group),
    expenseCount: expenses.filter((expense) => expense.groupId === group.id)
      .length,
  };
}
export function hasMember(group: Group, userId: string) {
  return group.memberIds.includes(userId);
}
export function groupForUser(groupId: string, userId: string) {
  const group = groups.get(groupId);
  if (!group) return { error: "Group not found.", status: 404 as const };
  if (!hasMember(group, userId))
    return {
      error: "You are not a member of this group.",
      status: 403 as const,
    };
  return { group };
}
