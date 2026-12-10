/** Shared cost endpoints. */
import { app } from "../app.js";
import { plans, publicPlan, bodyOf, getUser } from "../domain.js";
import type { Plan } from "../domain.js";
import { randomUUID } from "node:crypto";

app.post("/plans/:planId/costs", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    amount?: unknown;
    responsibleId?: unknown;
    status?: unknown;
  }>(request);
  const user = getUser(body.userId);
  const plan = plans.get(planId);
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
  const responsibleId =
    typeof body.responsibleId === "string" &&
    plan.memberIds.includes(body.responsibleId)
      ? body.responsibleId
      : undefined;
  plan.costs.push({
    id: randomUUID(),
    title,
    amount,
    ...(responsibleId ? { responsibleId } : {}),
    status: body.status === "paid" ? "paid" : "planned",
    createdById: user.id,
    createdAt: new Date().toISOString(),
  });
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
    status?: unknown;
  }>(request);
  const user = getUser(body.userId);
  const plan = plans.get(planId);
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
  if (body.responsibleId === "") delete item.responsibleId;
  else if (
    typeof body.responsibleId === "string" &&
    plan.memberIds.includes(body.responsibleId)
  )
    item.responsibleId = body.responsibleId;
  if (body.status === "planned" || body.status === "paid")
    item.status = body.status;
  item.title = title;
  item.amount = amount;
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/costs/:costId/delete", async (request, reply) => {
  const { planId, costId } = request.params as {
    planId: string;
    costId: string;
  };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = getUser(body.userId);
  const plan = plans.get(planId);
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
  plan.costs = plan.costs.filter((entry) => entry.id !== costId);
  return { plan: publicPlan(plan, user.id, true) };
});
