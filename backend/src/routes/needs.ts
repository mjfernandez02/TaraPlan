/** Checklist need endpoints. */
import { app } from "../app.js";
import { plans, publicPlan, bodyOf, getUser } from "../domain.js";
import type { NeedStatus, Plan } from "../domain.js";
import { randomUUID } from "node:crypto";
import { database } from "../database.js";
import {
  addNeedInDatabase,
  deleteNeedInDatabase,
  editNeedInDatabase,
  findPlanInDatabase,
  findUserInDatabase,
  isUuid,
} from "../repositories/planRepository.js";

async function resolveUser(userId: unknown) {
  if (!database) return getUser(userId);
  return isUuid(userId) ? findUserInDatabase(userId) : undefined;
}

async function resolvePlan(planId: string): Promise<Plan | undefined> {
  if (!database) return plans.get(planId);
  return isUuid(planId) ? findPlanInDatabase(planId) : undefined;
}

app.post("/plans/:planId/needs", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    details?: unknown;
    responsibleId?: unknown;
    status?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before adding a checklist item." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "Finalize the plan before adding checklist items." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before editing its checklist." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";
  if (title.length < 2 || title.length > 100 || details.length > 300)
    return reply.code(400).send({
      error: "Enter a checklist title and keep details under 300 characters.",
    });
  const responsibleId =
    typeof body.responsibleId === "string" &&
    plan.memberIds.includes(body.responsibleId)
      ? body.responsibleId
      : undefined;
  const status: NeedStatus =
    body.status === "offered" || body.status === "covered"
      ? body.status
      : "needed";
  const need = {
    id: randomUUID(),
    title,
    details,
    ...(responsibleId ? { responsibleId } : {}),
    status,
    createdById: user.id,
    createdAt: new Date().toISOString(),
  };
  if (database) {
    const result = await addNeedInDatabase({ planId, userId: user.id, need });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return reply.code(201).send({ plan: publicPlan(result.plan, user.id, true) });
  }
  plan.needs.push(need);
  return reply.code(201).send({ plan: publicPlan(plan, user.id, true) });
});

app.post("/plans/:planId/needs/:needId/edit", async (request, reply) => {
  const { planId, needId } = request.params as {
    planId: string;
    needId: string;
  };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    details?: unknown;
    responsibleId?: unknown;
    status?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply.code(401).send({ error: "Sign in before editing this item." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before editing its checklist." });
  const item = plan.needs.find((entry) => entry.id === needId);
  if (!item)
    return reply
      .code(404)
      .send({ error: "This checklist item no longer exists." });
  if (item.createdById !== user.id && plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only its creator or the organizer can edit this item." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const details = typeof body.details === "string" ? body.details.trim() : "";
  if (title.length < 2 || title.length > 100 || details.length > 300)
    return reply.code(400).send({
      error: "Enter a checklist title and keep details under 300 characters.",
    });
  if (database) {
    if (!isUuid(needId))
      return reply.code(404).send({ error: "This checklist item no longer exists." });
    const responsibleId =
      body.responsibleId === ""
        ? null
        : typeof body.responsibleId === "string" && plan.memberIds.includes(body.responsibleId)
          ? body.responsibleId
          : undefined;
    const status: NeedStatus | undefined =
      body.status === "needed" || body.status === "offered" || body.status === "covered"
        ? body.status
        : undefined;
    const result = await editNeedInDatabase({
      planId,
      needId,
      userId: user.id,
      title,
      details,
      ...(responsibleId !== undefined ? { responsibleId } : {}),
      ...(status !== undefined ? { status } : {}),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  if (body.responsibleId === "") delete item.responsibleId;
  else if (
    typeof body.responsibleId === "string" &&
    plan.memberIds.includes(body.responsibleId)
  )
    item.responsibleId = body.responsibleId;
  if (
    body.status === "needed" ||
    body.status === "offered" ||
    body.status === "covered"
  )
    item.status = body.status;
  item.title = title;
  item.details = details;
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/needs/:needId/delete", async (request, reply) => {
  const { planId, needId } = request.params as {
    planId: string;
    needId: string;
  };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before deleting this item." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before editing its checklist." });
  const item = plan.needs.find((entry) => entry.id === needId);
  if (!item)
    return reply
      .code(404)
      .send({ error: "This checklist item no longer exists." });
  if (item.createdById !== user.id && plan.ownerId !== user.id)
    return reply.code(403).send({
      error: "Only its creator or the organizer can delete this item.",
    });
  if (database) {
    if (!isUuid(needId))
      return reply.code(404).send({ error: "This checklist item no longer exists." });
    const result = await deleteNeedInDatabase({ planId, needId, userId: user.id });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  plan.needs = plan.needs.filter((entry) => entry.id !== needId);
  return { plan: publicPlan(plan, user.id, true) };
});
