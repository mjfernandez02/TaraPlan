/** Identity, account, and health endpoints. */
import { app } from "../app.js";
import {
  users,
  emailIndex,
  groups,
  expenses,
  plans,
  bodyOf,
  getUser,
} from "../domain.js";
import { randomUUID } from "node:crypto";

app.get("/health", async () => ({ status: "ok", service: "taraplan-api" }));

// Local prototype identity only; replace with a managed auth provider before deployment.
app.post("/dev/sign-in", async (request, reply) => {
  const body = bodyOf<{ displayName?: unknown; email?: unknown }>(request);
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "";
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (
    displayName.length < 2 ||
    displayName.length > 80 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  )
    return reply
      .code(400)
      .send({ error: "Enter a name and a valid email address." });
  let user = users.get(emailIndex.get(email) ?? "");
  if (!user) {
    user = { id: randomUUID(), displayName, email };
    users.set(user.id, user);
    emailIndex.set(email, user.id);
  } else {
    user.displayName = displayName;
  }
  return { user };
});

app.post("/dev/profile", async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; displayName?: unknown }>(request);
  const user = getUser(body.userId);
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "";
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in again before changing your profile." });
  if (displayName.length < 2 || displayName.length > 80)
    return reply.code(400).send({
      error: "Your display name must be between 2 and 80 characters.",
    });
  user.displayName = displayName;
  return { user };
});

app.post("/dev/account/delete", async (request, reply) => {
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in again before deleting this demo account." });

  for (const [planId, plan] of plans) {
    if (!plan.memberIds.includes(user.id)) continue;
    plan.memberIds = plan.memberIds.filter((memberId) => memberId !== user.id);
    plan.responses.delete(user.id);
    plan.availability.delete(user.id);
    plan.optionVotes.delete(user.id);
    plan.contributions.delete(user.id);
    if (plan.ownerId === user.id) {
      const replacementOwnerId = plan.memberIds[0];
      if (!replacementOwnerId) {
        plans.delete(planId);
        continue;
      }
      plan.ownerId = replacementOwnerId;
    }
    for (const need of plan.needs)
      if (need.responsibleId === user.id) delete need.responsibleId;
    for (const cost of plan.costs)
      if (cost.responsibleId === user.id) delete cost.responsibleId;
  }

  const deletedGroupIds = new Set<string>();
  for (const [groupId, group] of groups) {
    if (!group.memberIds.includes(user.id)) continue;
    group.memberIds = group.memberIds.filter(
      (memberId) => memberId !== user.id,
    );
    if (group.ownerId === user.id) {
      const replacementOwnerId = group.memberIds[0];
      if (replacementOwnerId) group.ownerId = replacementOwnerId;
      else {
        groups.delete(groupId);
        deletedGroupIds.add(groupId);
      }
    }
  }
  for (let index = expenses.length - 1; index >= 0; index--) {
    const expense = expenses[index];
    if (!expense) continue;
    if (deletedGroupIds.has(expense.groupId) || expense.paidBy === user.id)
      expenses.splice(index, 1);
    else
      expense.shares = expense.shares.filter(
        (share) => share.userId !== user.id,
      );
  }

  users.delete(user.id);
  emailIndex.delete(user.email);
  return { deleted: true };
});
