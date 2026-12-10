/** Date availability and polling endpoints. */
import { app } from "../app.js";
import {
  plans,
  validDate,
  publicPlan,
  validDateList,
  bodyOf,
  getUser,
} from "../domain.js";
import type { Plan } from "../domain.js";

app.post("/plans/:planId/availability", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{ userId?: unknown; dates?: unknown }>(request);
  const user = getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in to update your availability." });
  const plan = plans.get(planId);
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
    body.dates.length > 20 ||
    !body.dates.every(validDate) ||
    body.dates.some((date) => !plan.dates.includes(date))
  ) {
    return reply
      .code(400)
      .send({ error: "Choose from the dates currently in this poll." });
  }
  plan.availability.set(user.id, new Set(body.dates as string[]));
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/dates", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    dates?: unknown;
    votingDeadline?: unknown;
  }>(request);
  const user = getUser(body.userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in before adding dates." });
  const plan = plans.get(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only the organizer can add date options." });
  if (plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "This plan is finalized. Date options are closed." });
  if (plan.dateMode !== "poll")
    return reply.code(400).send({ error: "This plan uses a fixed date." });
  if (!validDateList(body.dates))
    return reply
      .code(400)
      .send({ error: "Add at least one valid date option." });
  if (
    body.votingDeadline !== undefined &&
    body.votingDeadline !== "" &&
    !validDate(body.votingDeadline)
  )
    return reply
      .code(400)
      .send({ error: "Choose a valid reply deadline or leave it empty." });
  if (
    validDate(body.votingDeadline) &&
    body.votingDeadline < new Date().toISOString().slice(0, 10)
  )
    return reply
      .code(400)
      .send({ error: "The reply deadline must be today or later." });
  const pollClosed = Boolean(
    plan.votingDeadline &&
    plan.votingDeadline < new Date().toISOString().slice(0, 10),
  );
  if (pollClosed && !validDate(body.votingDeadline))
    return reply.code(409).send({
      error:
        "This poll is closed. Add a new reply deadline to reopen date voting.",
    });
  const added = (body.dates as string[]).filter(
    (date) => !plan.dates.includes(date),
  );
  if (!added.length)
    return reply
      .code(409)
      .send({ error: "Those dates are already in the poll." });
  if (plan.dates.length + added.length > 20)
    return reply
      .code(400)
      .send({ error: "A date poll can have up to 20 options." });
  plan.dates.push(...added);
  if (validDate(body.votingDeadline)) plan.votingDeadline = body.votingDeadline;
  return { plan: publicPlan(plan, user.id, true) };
});
