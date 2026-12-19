/** Shared cost endpoints. */
import { app } from "../app.js";
import { plans, publicPlan, bodyOf, getUser } from "../domain.js";
import type { CostItem, Plan } from "../domain.js";
import { randomUUID } from "node:crypto";
import { database } from "../database.js";
import {
  addCostInDatabase,
  deleteCostInDatabase,
  editCostInDatabase,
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

function assignedMember(value: unknown, plan: Plan) {
  if (value === undefined || value === null || value === "")
    return { valid: true as const, id: undefined };
  if (typeof value !== "string") return { valid: false as const };
  const id = value.trim();
  if (!id) return { valid: true as const, id: undefined };
  return plan.memberIds.includes(id)
    ? { valid: true as const, id }
    : { valid: false as const };
}

function isCostStatus(value: unknown): value is CostItem["status"] {
  return value === "planned" || value === "paid";
}

app.post("/plans/:planId/costs", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    amount?: unknown;
    responsibleId?: unknown;
    paidById?: unknown;
    status?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply.code(401).send({ error: "Sign in before adding a cost." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "Finalize the plan before adding shared costs." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before editing shared costs." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const amount = body.amount;
  const responsible = assignedMember(body.responsibleId, plan);
  const paidBy = assignedMember(body.paidById, plan);
  const status = body.status === undefined ? "planned" : body.status;
  if (!responsible.valid)
    return reply
      .code(400)
      .send({ error: "Choose a current plan member for this cost." });
  if (!paidBy.valid || (status === "paid" && !paidBy.id))
    return reply.code(400).send({
      error: status === "paid" ? "Choose who paid this cost." : "Choose a current member as payer.",
    });
  if (!isCostStatus(status))
    return reply
      .code(400)
      .send({ error: "Choose Planned or Paid for the cost status." });
  if (
    title.length < 2 ||
    title.length > 100 ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > 100000000
  )
    return reply
      .code(400)
      .send({ error: "Enter a cost name and a valid PHP amount." });
  const costItem: CostItem = {
    id: randomUUID(),
    title,
    amount,
    ...(responsible.id ? { responsibleId: responsible.id } : {}),
    ...(paidBy.id ? { paidById: paidBy.id } : {}),
    status,
    createdById: user.id,
    createdAt: new Date().toISOString(),
  };
  if (database) {
    const result = await addCostInDatabase({ planId, userId: user.id, cost: costItem });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return reply.code(201).send({ plan: publicPlan(result.plan, user.id, true) });
  }
  plan.costs.push(costItem);
  return reply.code(201).send({ plan: publicPlan(plan, user.id, true) });
});

app.post("/plans/:planId/costs/:costId/edit", async (request, reply) => {
  const { planId, costId } = request.params as {
    planId: string;
    costId: string;
  };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    amount?: unknown;
    responsibleId?: unknown;
    paidById?: unknown;
    status?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply.code(401).send({ error: "Sign in before editing this cost." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before editing shared costs." });
  const item = plan.costs.find((entry) => entry.id === costId);
  if (!item)
    return reply.code(404).send({ error: "This cost no longer exists." });
  if (item.createdById !== user.id && plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only its creator or the organizer can edit this cost." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const amount = body.amount;
  const responsible = body.responsibleId === undefined
    ? { valid: true as const, id: item.responsibleId }
    : assignedMember(body.responsibleId, plan);
  const paidBy = body.paidById === undefined
    ? { valid: true as const, id: item.paidById }
    : assignedMember(body.paidById, plan);
  const status = body.status === undefined ? item.status : body.status;
  if (!responsible.valid)
    return reply
      .code(400)
      .send({ error: "Choose a current plan member for this cost." });
  if (!paidBy.valid || (status === "paid" && !paidBy.id))
    return reply.code(400).send({
      error: status === "paid" ? "Choose who paid this cost." : "Choose a current member as payer.",
    });
  if (!isCostStatus(status))
    return reply
      .code(400)
      .send({ error: "Choose Planned or Paid for the cost status." });
  if (
    title.length < 2 ||
    title.length > 100 ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    amount > 100000000
  )
    return reply
      .code(400)
      .send({ error: "Enter a cost name and a valid PHP amount." });
  if (database) {
    if (!isUuid(costId))
      return reply.code(404).send({ error: "This cost no longer exists." });
    const result = await editCostInDatabase({
      planId,
      costId,
      userId: user.id,
      title,
      amount,
      responsibleId: responsible.id ?? null,
      paidById: status === "paid" ? paidBy.id ?? null : null,
      status,
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  item.title = title;
  item.amount = amount;
  if (responsible.id) item.responsibleId = responsible.id;
  else delete item.responsibleId;
  if (status === "paid" && paidBy.id) item.paidById = paidBy.id;
  else delete item.paidById;
  item.status = status;
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/costs/:costId/delete", async (request, reply) => {
  const { planId, costId } = request.params as {
    planId: string;
    costId: string;
  };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before deleting this cost." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before editing shared costs." });
  const item = plan.costs.find((entry) => entry.id === costId);
  if (!item)
    return reply.code(404).send({ error: "This cost no longer exists." });
  if (item.createdById !== user.id && plan.ownerId !== user.id)
    return reply.code(403).send({
      error: "Only its creator or the organizer can delete this cost.",
    });
  if (database) {
    if (!isUuid(costId))
      return reply.code(404).send({ error: "This cost no longer exists." });
    const result = await deleteCostInDatabase({ planId, costId, userId: user.id });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  plan.costs = plan.costs.filter((entry) => entry.id !== costId);
  return { plan: publicPlan(plan, user.id, true) };
});
