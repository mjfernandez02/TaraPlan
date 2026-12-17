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
import { database } from "../database.js";
import {
  findAuthUserIdInDatabase,
  findUserInDatabase,
  updateUserInDatabase,
  upsertUserInDatabase,
  isUuid,
} from "../repositories/planRepository.js";
import { deleteSupabaseAuthUser, supabaseAuthConfigured } from "../auth.js";

app.get("/health", async () => ({ status: "ok", service: "taraplano-api" }));

app.get("/ready", async (request, reply) => {
  let databaseStatus: "ready" | "not_configured" | "unavailable" = database
    ? "ready"
    : "not_configured";
  if (database) {
    try {
      await database.query("SELECT 1");
    } catch (error) {
      request.log.error({ err: error }, "Readiness database check failed");
      databaseStatus = "unavailable";
    }
  }

  const authStatus = supabaseAuthConfigured ? "configured" : "not_configured";
  const accountDeletionConfigured = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
  const isProduction = process.env.NODE_ENV === "production";
  const ready = isProduction
    ? databaseStatus === "ready" && supabaseAuthConfigured && accountDeletionConfigured
    : databaseStatus !== "unavailable";

  return reply.code(ready ? 200 : 503).send({
    status: ready ? "ready" : "not_ready",
    service: "taraplano-api",
    checks: {
      database: databaseStatus,
      supabaseAuth: authStatus,
      accountDeletion: accountDeletionConfigured ? "configured" : "not_configured",
    },
  });
});

app.get("/auth/me", async (request, reply) => {
  const userId = (request.query as { userId?: unknown }).userId;
  const user = database && isUuid(userId)
    ? await findUserInDatabase(userId)
    : getUser(userId);
  if (!user) return reply.code(401).send({ error: "Sign in to continue." });
  return { user };
});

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
  if (database) {
    const user = await upsertUserInDatabase(displayName, email);
    return { user };
  }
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

app.post("/account/profile", async (request, reply) => {
  const body = bodyOf<{ userId?: unknown; displayName?: unknown }>(request);
  const displayName =
    typeof body.displayName === "string" ? body.displayName.trim() : "";
  if (!isUuid(body.userId))
    return reply
      .code(401)
      .send({ error: "Sign in again before changing your profile." });
  if (displayName.length < 2 || displayName.length > 80)
    return reply.code(400).send({
      error: "Your display name must be between 2 and 80 characters.",
    });
  if (database) {
    const user = await updateUserInDatabase(body.userId, displayName);
    if (!user)
      return reply
        .code(401)
        .send({ error: "Sign in again before changing your profile." });
    return { user };
  }
  const user = getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in again before changing your profile." });
  user.displayName = displayName;
  return { user };
});

app.post("/account/delete", async (request, reply) => {
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = database && isUuid(body.userId)
    ? await findUserInDatabase(body.userId)
    : getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in again before deleting this demo account." });

  if (database) {
    if (supabaseAuthConfigured) {
      const authUserId = await findAuthUserIdInDatabase(user.id);
      if (!authUserId)
        return reply.code(409).send({ error: "This account is not linked to Supabase Auth." });
      try {
        await deleteSupabaseAuthUser(authUserId);
      } catch (error) {
        request.log.error({ err: error }, "Could not delete the Supabase Auth account");
        return reply.code(503).send({
          error: "Account deletion is not fully configured. Ask the organizer to set the backend service key.",
        });
      }
    }
    await database.query("DELETE FROM app_users WHERE id = $1", [user.id]);
    users.delete(user.id);
    emailIndex.delete(user.email);
    return { deleted: true };
  }

  for (const [planId, plan] of plans) {
    if (!plan.memberIds.includes(user.id)) continue;
    plan.memberIds = plan.memberIds.filter((memberId) => memberId !== user.id);
    plan.responses.delete(user.id);
    plan.availability.delete(user.id);
    plan.timeAvailability.delete(user.id);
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
    for (const need of plan.needs) {
      if (need.responsibleId === user.id) {
        delete need.responsibleId;
      }
    }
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
