/** Plan idea and voting endpoints. */
import { app } from "../app.js";
import { plans, publicPlan, bodyOf, getUser } from "../domain.js";
import type { PlanOption, Plan } from "../domain.js";
import { randomUUID } from "node:crypto";
import { database } from "../database.js";
import {
  addOptionInDatabase,
  deleteOptionInDatabase,
  editOptionInDatabase,
  findPlanInDatabase,
  findUserInDatabase,
  isUuid,
  voteForOptionInDatabase,
} from "../repositories/planRepository.js";

async function resolveUser(userId: unknown) {
  if (!database) return getUser(userId);
  return isUuid(userId) ? findUserInDatabase(userId) : undefined;
}

async function resolvePlan(planId: string): Promise<Plan | undefined> {
  if (!database) return plans.get(planId);
  return isUuid(planId) ? findPlanInDatabase(planId) : undefined;
}

app.post("/plans/:planId/options", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    description?: unknown;
    location?: unknown;
    estimatedCostPerPerson?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before adding a plan option." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join the plan before adding an option." });
  if (plan.finalizedAt)
    return reply.code(409).send({
      error: "This plan is finalized. Edit event details on the event page.",
    });
  if (
    plan.votingDeadline &&
    plan.votingDeadline < new Date().toISOString().slice(0, 10)
  )
    return reply.code(409).send({
      error: "Option voting has closed. Ask the organizer to reopen the poll.",
    });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const location =
    typeof body.location === "string" ? body.location.trim() : "";
  if (title.length < 2 || title.length > 80)
    return reply
      .code(400)
      .send({ error: "Option names must be between 2 and 80 characters." });
  if (description.length > 500 || location.length > 120)
    return reply.code(400).send({ error: "Keep the option details shorter." });
  const cost = body.estimatedCostPerPerson;
  if (
    cost !== undefined &&
    cost !== null &&
    cost !== "" &&
    (typeof cost !== "number" ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      cost > 10000000)
  )
    return reply
      .code(400)
      .send({ error: "Enter a valid estimated cost per person." });
  const option: PlanOption = {
    id: randomUUID(),
    title,
    description,
    location,
    ...(typeof cost === "number" ? { estimatedCostPerPerson: cost } : {}),
    createdById: user.id,
    createdAt: new Date().toISOString(),
  };
  if (database) {
    const result = await addOptionInDatabase({
      planId,
      userId: user.id,
      option,
      today: new Date().toISOString().slice(0, 10),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return reply.code(201).send({ plan: publicPlan(result.plan, user.id, true) });
  }
  plan.options.push(option);
  return reply.code(201).send({ plan: publicPlan(plan, user.id, true) });
});

app.post("/plans/:planId/options/:optionId/vote", async (request, reply) => {
  const { planId, optionId } = request.params as {
    planId: string;
    optionId: string;
  };
  const body = bodyOf<{ userId?: unknown; remove?: unknown }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user) return reply.code(401).send({ error: "Sign in before voting." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply.code(403).send({ error: "Join the plan before voting." });
  if (plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "Voting is closed because this plan is finalized." });
  if (!plan.options.some((option) => option.id === optionId))
    return reply
      .code(404)
      .send({ error: "That option is no longer available." });
  if (
    plan.votingDeadline &&
    plan.votingDeadline < new Date().toISOString().slice(0, 10)
  )
    return reply.code(409).send({
      error:
        "Voting has closed. Ask the organizer if the poll can be reopened.",
    });
  if (database) {
    if (!isUuid(optionId))
      return reply.code(404).send({ error: "That option is no longer available." });
    const result = await voteForOptionInDatabase({
      planId,
      optionId,
      userId: user.id,
      remove: body.remove === true,
      today: new Date().toISOString().slice(0, 10),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  if (body.remove === true && plan.optionVotes.get(user.id) === optionId)
    plan.optionVotes.delete(user.id);
  else plan.optionVotes.set(user.id, optionId);
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/options/:optionId/edit", async (request, reply) => {
  const { planId, optionId } = request.params as {
    planId: string;
    optionId: string;
  };
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    description?: unknown;
    location?: unknown;
    estimatedCostPerPerson?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before editing this option." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.finalizedAt)
    return reply.code(409).send({
      error: "This plan is finalized. Edit event details on the event page.",
    });
  const option = plan.options.find((item) => item.id === optionId);
  if (!option)
    return reply
      .code(404)
      .send({ error: "That option is no longer available." });
  if (option.createdById !== user.id && plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only the option creator or organizer can edit it." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const description =
    typeof body.description === "string" ? body.description.trim() : "";
  const location =
    typeof body.location === "string" ? body.location.trim() : "";
  const cost = body.estimatedCostPerPerson;
  if (title.length < 2 || title.length > 80)
    return reply
      .code(400)
      .send({ error: "Option names must be between 2 and 80 characters." });
  if (description.length > 500 || location.length > 120)
    return reply.code(400).send({ error: "Keep the option details shorter." });
  if (
    cost !== undefined &&
    cost !== null &&
    cost !== "" &&
    (typeof cost !== "number" ||
      !Number.isFinite(cost) ||
      cost < 0 ||
      cost > 10000000)
  )
    return reply
      .code(400)
      .send({ error: "Enter a valid estimated cost per person." });
  if (database) {
    if (!isUuid(optionId))
      return reply.code(404).send({ error: "That option is no longer available." });
    const result = await editOptionInDatabase({
      planId,
      optionId,
      userId: user.id,
      option: {
        title,
        description,
        location,
        ...(typeof cost === "number" ? { estimatedCostPerPerson: cost } : {}),
      },
      today: new Date().toISOString().slice(0, 10),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  option.title = title;
  option.description = description;
  option.location = location;
  if (typeof cost === "number") option.estimatedCostPerPerson = cost;
  else delete option.estimatedCostPerPerson;
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/options/:optionId/delete", async (request, reply) => {
  const { planId, optionId } = request.params as {
    planId: string;
    optionId: string;
  };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before removing this option." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.finalizedAt)
    return reply.code(409).send({
      error: "This plan is finalized. Edit event details on the event page.",
    });
  const option = plan.options.find((item) => item.id === optionId);
  if (!option)
    return reply
      .code(404)
      .send({ error: "That option is no longer available." });
  if (option.createdById !== user.id && plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only the option creator or organizer can remove it." });
  if (database) {
    if (!isUuid(optionId))
      return reply.code(404).send({ error: "That option is no longer available." });
    const result = await deleteOptionInDatabase({
      planId,
      optionId,
      userId: user.id,
      today: new Date().toISOString().slice(0, 10),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  plan.options = plan.options.filter((item) => item.id !== optionId);
  for (const [voterId, votedOptionId] of plan.optionVotes)
    if (votedOptionId === optionId) plan.optionVotes.delete(voterId);
  return { plan: publicPlan(plan, user.id, true) };
});
