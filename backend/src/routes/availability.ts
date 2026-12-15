/** Date availability and polling endpoints. */
import { app } from "../app.js";
import { plans, validDate, publicPlan, bodyOf, getUser } from "../domain.js";
import type { Plan } from "../domain.js";
import { database } from "../database.js";
import {
  addTimeSuggestionInDatabase,
  findPlanInDatabase,
  findUserInDatabase,
  isUuid,
  saveAvailabilityInDatabase,
} from "../repositories/planRepository.js";

async function resolveUser(userId: unknown) {
  if (!database) return getUser(userId);
  return isUuid(userId) ? findUserInDatabase(userId) : undefined;
}

async function resolvePlan(planId: string): Promise<Plan | undefined> {
  if (!database) return plans.get(planId);
  return isUuid(planId) ? findPlanInDatabase(planId) : undefined;
}

app.post("/plans/:planId/availability", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    dates?: unknown;
    times?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in to update your availability." });
  const plan = await resolvePlan(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join the plan before sharing your availability." });
  if (plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "This plan is finalized. Date replies are closed." });
  if (plan.dateMode !== "poll")
    return reply.code(400).send({ error: "This plan uses a fixed date." });
  if (
    plan.votingDeadline &&
    plan.votingDeadline < new Date().toISOString().slice(0, 10)
  )
    return reply.code(409).send({
      error:
        "Voting has closed. Ask the organizer if the poll can be reopened.",
    });
  if (
    !Array.isArray(body.dates) ||
    body.dates.length > 366 ||
    new Set(body.dates).size !== body.dates.length ||
    !body.dates.every(validDate) ||
    body.dates.some((date) => date < new Date().toISOString().slice(0, 10))
  ) {
    return reply
      .code(400)
      .send({ error: "Choose up to 366 valid future dates." });
  }
  const times =
    body.times === undefined
      ? [...(plan.timeAvailability.get(user.id) ?? [])]
      : body.times;
  if (
    !Array.isArray(times) ||
    times.length > plan.timeSuggestions.length ||
    new Set(times).size !== times.length ||
    !times.every(
      (time) => typeof time === "string" && plan.timeSuggestions.includes(time),
    )
  ) {
    return reply.code(400).send({ error: "Choose valid available times." });
  }
  const dates = body.dates as string[];
  if (database) {
    const result = await saveAvailabilityInDatabase({
      planId,
      userId: user.id,
      dates,
      times: times as string[],
      today: new Date().toISOString().slice(0, 10),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  plan.availability.set(user.id, new Set(dates));
  plan.timeAvailability.set(user.id, new Set(times as string[]));
  for (const date of dates) {
    if (!plan.dates.includes(date)) plan.dates.push(date);
  }
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/time-suggestions", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{ userId?: unknown; time?: unknown }>(request);
  const user = await resolveUser(body.userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in to suggest a time." });
  const plan = await resolvePlan(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply.code(403).send({ error: "Join the plan to suggest a time." });
  if (plan.dateMode !== "poll")
    return reply.code(400).send({ error: "This plan uses a fixed date." });
  if (plan.finalizedAt)
    return reply.code(409).send({ error: "This plan is finalized." });
  if (
    plan.votingDeadline &&
    plan.votingDeadline < new Date().toISOString().slice(0, 10)
  )
    return reply.code(409).send({ error: "Time voting has closed." });
  if (
    typeof body.time !== "string" ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(body.time)
  )
    return reply.code(400).send({ error: "Choose a valid time." });
  if (plan.timeSuggestions.includes(body.time))
    return reply
      .code(409)
      .send({ error: "That time has already been suggested." });
  if (database) {
    const result = await addTimeSuggestionInDatabase({
      planId,
      userId: user.id,
      time: body.time,
      today: new Date().toISOString().slice(0, 10),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  plan.timeSuggestions.push(body.time);
  plan.timeSuggestions.sort();
  return { plan: publicPlan(plan, user.id, true) };
});
