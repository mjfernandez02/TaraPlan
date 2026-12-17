/** Legacy group and expense endpoints. */
import { app } from "../app.js";
import {
  users,
  groups,
  expenses,
  bodyOf,
  getUser,
  publicGroup,
  hasMember,
  groupForUser,
} from "../domain.js";
import type { Group, Expense } from "../domain.js";
import { randomBytes, randomUUID } from "node:crypto";
import { database } from "../database.js";
import { consumeRateLimit } from "../rateLimit.js";
import {
  createGroupExpenseInDatabase,
  createGroupInDatabase,
  findGroupInDatabase,
  findUserInDatabase,
  isUuid,
  joinGroupInDatabase,
  listGroupExpensesInDatabase,
  listGroupsInDatabase,
} from "../repositories/planRepository.js";

async function resolveUser(userId: unknown) {
  if (!database) return getUser(userId);
  return isUuid(userId) ? findUserInDatabase(userId) : undefined;
}

async function resolveGroupForMember(
  groupId: string,
  userId: string,
): Promise<{ group: Group } | { status: 403 | 404; error: string }> {
  if (!database) {
    const access = groupForUser(groupId, userId);
    if ("error" in access)
      return {
        status: access.status === 403 ? 403 : 404,
        error: access.error,
      };
    return { group: access.group };
  }
  if (!isUuid(groupId)) return { status: 404, error: "Group not found." };
  const group = await findGroupInDatabase(groupId);
  if (!group) return { status: 404, error: "Group not found." };
  if (!group.memberIds.includes(userId))
    return { status: 403, error: "You are not a member of this group." };
  return { group };
}

app.get("/groups", async (request, reply) => {
  const userId = (request.query as { userId?: string }).userId;
  const user = await resolveUser(userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in to view your groups." });
  if (database) {
    const groupList = await listGroupsInDatabase(user.id);
    return { groups: groupList.map(publicGroup).sort((a, b) => a.name.localeCompare(b.name)) };
  }
  return {
    groups: [...groups.values()]
      .filter((group) => hasMember(group, userId!))
      .map(publicGroup)
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
});

app.post("/groups", async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; name?: unknown; currency?: unknown }>(
    request,
  );
  const user = await resolveUser(body.userId);
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const currency = typeof body.currency === "string" ? body.currency : "PHP";
  if (!user)
    return reply.code(401).send({ error: "Sign in before creating a group." });
  if (name.length < 2 || name.length > 60)
    return reply
      .code(400)
      .send({ error: "Group names must be between 2 and 60 characters." });
  if (!["PHP", "USD", "SGD"].includes(currency))
    return reply.code(400).send({ error: "Choose a supported currency." });
  const group: Group = {
    id: randomUUID(),
    name,
    currency,
    inviteCode: randomBytes(4).toString("hex").slice(0, 7).toUpperCase(),
    ownerId: user.id,
    memberIds: [user.id],
    createdAt: new Date().toISOString(),
  };
  if (database) {
    const saved = await createGroupInDatabase(group);
    return reply.code(201).send({ group: publicGroup(saved) });
  }
  groups.set(group.id, group);
  return reply.code(201).send({ group: publicGroup(group) });
});

app.post("/groups/join", async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; inviteCode?: unknown }>(request);
  const user = await resolveUser(body.userId);
  const code =
    typeof body.inviteCode === "string"
      ? body.inviteCode.trim().toUpperCase()
      : "";
  if (!user)
    return reply.code(401).send({ error: "Sign in before joining a group." });
  if (!code) return reply.code(400).send({ error: "Enter the invite code." });
  const joinLimit = consumeRateLimit(`group-join:${user.id}`, 10, 15 * 60_000);
  if (!joinLimit.allowed) {
    reply.header("Retry-After", String(joinLimit.retryAfterSeconds));
    return reply.code(429).send({
      error: "Too many group-code attempts. Please wait before trying again.",
    });
  }
  if (database) {
    const result = await joinGroupInDatabase({ inviteCode: code, userId: user.id });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { group: publicGroup(result.group) };
  }
  const group = [...groups.values()].find((item) => item.inviteCode === code);
  if (!group)
    return reply.code(404).send({
      error: "That invite code was not found. Check it and try again.",
    });
  if (!hasMember(group, user.id)) group.memberIds.push(user.id);
  return { group: publicGroup(group) };
});

app.get("/groups/:groupId/expenses", async (request, reply) => {
  const { groupId } = request.params as { groupId: string };
  const { userId } = request.query as { userId?: string };
  const user = await resolveUser(userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in to view expenses." });
  const access = await resolveGroupForMember(groupId, user.id);
  if ("error" in access)
    return reply.code(access.status ?? 500).send({ error: access.error });
  if (database) {
    const list = await listGroupExpensesInDatabase(groupId);
    return {
      expenses: list.map((expense) => ({
        ...expense,
        paidByName: users.get(expense.paidBy)?.displayName ?? "Unknown",
      })),
    };
  }
  const list = expenses
    .filter((expense) => expense.groupId === groupId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((expense) => ({
      ...expense,
      paidByName: users.get(expense.paidBy)?.displayName ?? "Unknown",
    }));
  return { expenses: list };
});

app.post("/groups/:groupId/expenses", async (request, reply) => {
  const { groupId } = request.params as { groupId: string };
  const body = bodyOf<{
    userId?: unknown;
    paidBy?: unknown;
    note?: unknown;
    amount?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in before adding an expense." });
  const access = await resolveGroupForMember(groupId, user.id);
  if ("error" in access)
    return reply.code(access.status ?? 500).send({ error: access.error });
  const note = typeof body.note === "string" ? body.note.trim() : "";
  const amount =
    typeof body.amount === "string" || typeof body.amount === "number"
      ? Number(body.amount)
      : NaN;
  const amountCentavos = Math.round(amount * 100);
  if (!note || note.length > 100)
    return reply
      .code(400)
      .send({ error: "Add a short description for this expense." });
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amountCentavos <= 0 ||
    amountCentavos > 100_000_000
  )
    return reply
      .code(400)
      .send({ error: "Enter an amount greater than zero." });
  const memberIds = [...access.group.memberIds];
  const evenShare = Math.floor(amountCentavos / memberIds.length);
  const extraCentavos = amountCentavos % memberIds.length;
  const expense: Expense = {
    id: randomUUID(),
    groupId,
    note,
    amountCentavos,
    paidBy: user.id,
    createdAt: new Date().toISOString(),
    shares: memberIds.map((userId, index) => ({
      userId,
      amountCentavos: evenShare + (index < extraCentavos ? 1 : 0),
    })),
  };
  if (database) {
    await createGroupExpenseInDatabase(expense);
    return reply.code(201).send({ expense });
  }
  expenses.push(expense);
  return reply.code(201).send({ expense });
});

app.get("/groups/:groupId/balances", async (request, reply) => {
  const { groupId } = request.params as { groupId: string };
  const { userId } = request.query as { userId?: string };
  const user = await resolveUser(userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in to view balances." });
  const access = await resolveGroupForMember(groupId, user.id);
  if ("error" in access)
    return reply.code(access.status ?? 500).send({ error: access.error });
  const expenseList = database
    ? await listGroupExpensesInDatabase(groupId)
    : expenses.filter((item) => item.groupId === groupId);
  const nets = new Map(access.group.memberIds.map((id) => [id, 0]));
  for (const expense of expenseList) {
    nets.set(
      expense.paidBy,
      (nets.get(expense.paidBy) ?? 0) + expense.amountCentavos,
    );
    for (const share of expense.shares)
      nets.set(
        share.userId,
        (nets.get(share.userId) ?? 0) - share.amountCentavos,
      );
  }
  const balances = access.group.memberIds.map((id) => ({
    userId: id,
    displayName: users.get(id)?.displayName ?? "Unknown",
    net: nets.get(id) ?? 0,
  }));
  const creditors = balances
    .filter((item) => item.net > 0)
    .map((item) => ({ ...item }));
  const debtors = balances
    .filter((item) => item.net < 0)
    .map((item) => ({ ...item }));
  creditors.sort((a, b) => b.net - a.net);
  debtors.sort((a, b) => a.net - b.net);
  const payments: {
    from: string;
    fromName: string;
    to: string;
    toName: string;
    amountCentavos: number;
  }[] = [];
  let i = 0;
  let j = 0;
  while (i < creditors.length && j < debtors.length) {
    const creditor = creditors[i]!;
    const debtor = debtors[j]!;
    const amountCentavos = Math.min(creditor.net, -debtor.net);
    payments.push({
      from: debtor.userId,
      fromName: debtor.displayName,
      to: creditor.userId,
      toName: creditor.displayName,
      amountCentavos,
    });
    creditor.net -= amountCentavos;
    debtor.net += amountCentavos;
    if (creditor.net === 0) i++;
    if (debtor.net === 0) j++;
  }
  return { balances, payments };
});
