/** Plan creation, invitations, and finalization endpoints. */
import { app } from "../app.js";
import {
  plans,
  validDate,
  publicPlan,
  bodyOf,
  getUser,
  removePlanMemberFromMemory,
} from "../domain.js";
import type { Plan } from "../domain.js";
import { randomBytes, randomUUID } from "node:crypto";
import { database } from "../database.js";
import { todayInAppTimeZone } from "../datePolicy.js";
import { consumeRateLimit } from "../rateLimit.js";
import {
  createPlanInDatabase,
  deletePlanInDatabase,
  editPlanInDatabase,
  editFinalEventInDatabase,
  finalizePlanInDatabase,
  findPlanByInviteInDatabase,
  findPlanInDatabase,
  findUserInDatabase,
  isUuid,
  listPlansInDatabase,
  reopenPlanPollInDatabase,
  respondToInviteInDatabase,
  removePlanMemberInDatabase,
} from "../repositories/planRepository.js";

function eventTimeValue(value: string) {
  const match = /^(0?[1-9]|1[0-2]):([0-5][0-9]) (AM|PM)$/i.exec(value);
  if (!match) return undefined;
  const [hourText, minuteText, periodText] = match.slice(1);
  if (!hourText || !minuteText || !periodText) return undefined;
  let hour = Number(hourText);
  const period = periodText.toUpperCase();
  if (period === "AM" && hour === 12) hour = 0;
  if (period === "PM" && hour !== 12) hour += 12;
  return `${String(hour).padStart(2, "0")}:${minuteText}`;
}

app.post("/plans", async (request, reply) => {
  const body = bodyOf<{
    userId?: unknown;
    title?: unknown;
    note?: unknown;
    dateMode?: unknown;
    dates?: unknown;
    fixedDate?: unknown;
    votingDeadline?: unknown;
  }>(request);
  const user = database && isUuid(body.userId)
    ? await findUserInDatabase(body.userId)
    : database
      ? undefined
      : getUser(body.userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in before creating a plan." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (title.length < 3 || title.length > 100)
    return reply
      .code(400)
      .send({ error: "Plan titles must be between 3 and 100 characters." });
  if (note.length > 500)
    return reply
      .code(400)
      .send({ error: "Keep the group note under 500 characters." });
  if (body.dateMode !== "poll" && body.dateMode !== "fixed")
    return reply
      .code(400)
      .send({ error: "Choose a date poll or a fixed date." });
  if (body.dateMode === "fixed" && !validDate(body.fixedDate))
    return reply.code(400).send({ error: "Choose a valid event date." });
  if (
    body.votingDeadline !== undefined &&
    body.votingDeadline !== "" &&
    !validDate(body.votingDeadline)
  )
    return reply
      .code(400)
      .send({ error: "Choose a valid voting deadline or leave it empty." });
  if (
    validDate(body.votingDeadline) &&
    body.votingDeadline < todayInAppTimeZone()
  )
    return reply
      .code(400)
      .send({ error: "The voting deadline must be today or later." });

  if (database) {
    const plan = await createPlanInDatabase({
      ownerId: user.id,
      title,
      note,
      dateMode: body.dateMode,
      ...(body.dateMode === "fixed" ? { fixedDate: body.fixedDate as string } : {}),
      ...(validDate(body.votingDeadline)
        ? { votingDeadline: body.votingDeadline }
        : {}),
    });
    return reply.code(201).send({ plan: publicPlan(plan, user.id, true) });
  }

  const plan: Plan = {
    id: randomUUID(),
    title,
    note,
    dateMode: body.dateMode,
    dates: [],
    ...(body.dateMode === "fixed"
      ? { fixedDate: body.fixedDate as string }
      : {}),
    ...(validDate(body.votingDeadline)
      ? { votingDeadline: body.votingDeadline }
      : {}),
    createdAt: new Date().toISOString(),
    ownerId: user.id,
    inviteToken: randomBytes(18).toString("base64url"),
    memberIds: [user.id],
    responses: new Map([[user.id, "joined"]]),
    availability: new Map(),
    timeAvailability: new Map(),
    timeSuggestions: [],
    options: [],
    optionVotes: new Map(),
    needs: [],
    costs: [],
    contributions: new Map(),
    payments: new Map(),
  };
  plans.set(plan.id, plan);
  return reply.code(201).send({ plan: publicPlan(plan, user.id, true) });
});

app.post("/plans/:planId/edit", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown; title?: unknown; note?: unknown; dateMode?: unknown;
    fixedDate?: unknown; votingDeadline?: unknown;
  }>(request);
  const user = database
    ? isUuid(body.userId) ? await findUserInDatabase(body.userId) : undefined
    : getUser(body.userId);
  if (!user) return reply.code(401).send({ error: "Sign in to edit this plan." });
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (title.length < 3 || title.length > 100)
    return reply.code(400).send({ error: "Plan titles must be between 3 and 100 characters." });
  if (note.length > 500)
    return reply.code(400).send({ error: "Keep the group note under 500 characters." });
  if (body.dateMode !== "poll" && body.dateMode !== "fixed")
    return reply.code(400).send({ error: "Choose a date poll or a fixed date." });
  if (body.dateMode === "fixed" &&
      (!validDate(body.fixedDate) || body.fixedDate < todayInAppTimeZone()))
    return reply.code(400).send({ error: "Choose a valid event date today or later." });
  if (body.dateMode === "poll" && body.votingDeadline !== undefined &&
      body.votingDeadline !== "" && !validDate(body.votingDeadline))
    return reply.code(400).send({ error: "Choose a valid voting deadline or leave it empty." });
  if (body.dateMode === "poll" && validDate(body.votingDeadline) &&
      body.votingDeadline < todayInAppTimeZone())
    return reply.code(400).send({ error: "The voting deadline must be today or later." });

  if (database) {
    if (!isUuid(planId)) return reply.code(404).send({ error: "Plan not found." });
    const result = await editPlanInDatabase({
      planId, userId: user.id, title, note, dateMode: body.dateMode,
      ...(body.dateMode === "fixed" ? { fixedDate: body.fixedDate as string } : {}),
      ...(body.dateMode === "poll" && validDate(body.votingDeadline)
        ? { votingDeadline: body.votingDeadline } : {}),
    });
    if ("status" in result) return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }

  const plan = plans.get(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.ownerId !== user.id)
    return reply.code(403).send({ error: "Only the organizer can edit this plan." });
  if (plan.finalizedAt)
    return reply.code(409).send({ error: "A finalized plan cannot be edited here." });
  if (plan.dateMode !== body.dateMode) {
    plan.availability.clear();
    plan.timeAvailability.clear();
    plan.dates = [];
  }
  plan.title = title;
  plan.note = note;
  plan.dateMode = body.dateMode;
  delete plan.fixedDate;
  delete plan.votingDeadline;
  if (body.dateMode === "fixed") {
    plan.fixedDate = body.fixedDate as string;
    plan.dates = [plan.fixedDate];
  } else if (validDate(body.votingDeadline)) {
    plan.votingDeadline = body.votingDeadline;
  }
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/reopen", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{ userId?: unknown; votingDeadline?: unknown }>(request);
  const user = database
    ? isUuid(body.userId) ? await findUserInDatabase(body.userId) : undefined
    : getUser(body.userId);
  if (!user) return reply.code(401).send({ error: "Sign in to reopen this poll." });
  if (body.votingDeadline !== undefined && body.votingDeadline !== "" &&
      !validDate(body.votingDeadline))
    return reply.code(400).send({ error: "Choose a valid voting deadline or leave it empty." });
  if (validDate(body.votingDeadline) && body.votingDeadline < todayInAppTimeZone())
    return reply.code(400).send({ error: "The voting deadline must be today or later." });

  if (database) {
    if (!isUuid(planId)) return reply.code(404).send({ error: "Plan not found." });
    const result = await reopenPlanPollInDatabase({
      planId, userId: user.id, today: todayInAppTimeZone(),
      ...(validDate(body.votingDeadline) ? { votingDeadline: body.votingDeadline } : {}),
    });
    if ("status" in result) return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }

  const plan = plans.get(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.ownerId !== user.id)
    return reply.code(403).send({ error: "Only the organizer can reopen this poll." });
  if (plan.finalizedAt)
    return reply.code(409).send({ error: "A finalized plan cannot be reopened." });
  if (plan.dateMode !== "poll")
    return reply.code(409).send({ error: "This plan does not have a date poll." });
  if (!plan.votingDeadline || plan.votingDeadline >= todayInAppTimeZone())
    return reply.code(409).send({ error: "This poll is already open." });
  delete plan.votingDeadline;
  if (validDate(body.votingDeadline)) plan.votingDeadline = body.votingDeadline;
  return { plan: publicPlan(plan, user.id, true) };
});

app.get("/plans", async (request, reply) => {
  const { userId } = request.query as { userId?: string };
  const user = database && isUuid(userId)
    ? await findUserInDatabase(userId)
    : database
      ? undefined
      : getUser(userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in to view your plans." });
  if (database) {
    const plans = await listPlansInDatabase(user.id);
    return { plans: plans.map((plan) => publicPlan(plan, user.id, true)) };
  }
  const list = [...plans.values()]
    .filter((plan) => plan.memberIds.includes(userId!))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((plan) => publicPlan(plan, userId, true));
  return { plans: list };
});

app.get("/plans/:planId", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const { userId } = request.query as { userId?: string };
  const user = database && isUuid(userId)
    ? await findUserInDatabase(userId)
    : database
      ? undefined
      : getUser(userId);
  if (!user)
    return reply.code(401).send({ error: "Sign in to view this plan." });
  if (database && !isUuid(planId))
    return reply.code(404).send({ error: "Plan not found." });
  const plan = database
    ? await findPlanInDatabase(planId)
    : plans.get(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan to see its details." });
  return { plan: publicPlan(plan, user.id, true) };
});

app.get("/invites/:token", async (request, reply) => {
  const { token } = request.params as { token: string };
  const { userId } = request.query as { userId?: string };
  const viewer = database && isUuid(userId)
    ? await findUserInDatabase(userId)
    : database
      ? undefined
      : getUser(userId);
  const plan = database
    ? await findPlanByInviteInDatabase(token)
    : [...plans.values()].find((item) => item.inviteToken === token);
  if (!plan)
    return reply.code(404).send({
      error:
        "This invite link is unavailable. Ask the organizer for a new link.",
    });
  const fullPlan = publicPlan(plan, viewer?.id);
  // Invite links preview the plan, but do not grant access to member-specific
  // names, assignments, costs, or payment updates before the person joins.
  const isMember = Boolean(viewer && plan.memberIds.includes(viewer.id));
  const preview = isMember
    ? fullPlan
    : {
        ...fullPlan,
        ownerId: "",
        members: [],
        needs: [],
        costs: [],
        contributions: [],
        timeSuggestions: [],
        timeAvailabilityCounts: [],
        myAvailability: undefined,
        myTimeAvailability: undefined,
        options: fullPlan.options.map((option) => ({
          ...option,
          createdById: "",
          createdByName: "Plan member",
          myVote: false,
        })),
        selectedOption: fullPlan.selectedOption
          ? {
              ...fullPlan.selectedOption,
              createdById: "",
              createdByName: "Plan member",
              myVote: false,
            }
          : undefined,
      };
  const { inviteToken: _inviteToken, ...safePreview } = preview;
  return { plan: safePreview };
});

app.post("/invites/:token/respond", async (request, reply) => {
  const { token } = request.params as { token: string };
  const body = bodyOf<{ userId?: unknown; response?: unknown }>(request);
  const user = database && isUuid(body.userId)
    ? await findUserInDatabase(body.userId)
    : database
      ? undefined
      : getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before responding to this invitation." });
  const responseLimit = consumeRateLimit(`invite-response:${user.id}`, 20, 15 * 60_000);
  if (!responseLimit.allowed) {
    reply.header("Retry-After", String(responseLimit.retryAfterSeconds));
    return reply.code(429).send({
      error: "Too many invitation responses. Please wait before trying again.",
    });
  }
  if (body.response !== "joined" && body.response !== "declined")
    return reply
      .code(400)
      .send({ error: "Choose whether to join or decline this invitation." });
  if (database) {
    if (!isUuid(user.id))
      return reply.code(401).send({ error: "Sign in before responding to this invitation." });
    const invitePlan = await findPlanByInviteInDatabase(token);
    if (!invitePlan)
      return reply.code(404).send({
        error: "This invite link is unavailable. Ask the organizer for a new link.",
      });
    if (user.id === invitePlan.ownerId && body.response === "declined")
      return reply.code(400).send({ error: "The organizer cannot decline their own plan." });
    const result = await respondToInviteInDatabase(
      invitePlan.id,
      user.id,
      body.response,
    );
    if (!result.plan)
      return reply.code(404).send({ error: "This invite link is unavailable. Ask the organizer for a new link." });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  const plan = [...plans.values()].find((item) => item.inviteToken === token);
  if (!plan)
    return reply.code(404).send({
      error:
        "This invite link is unavailable. Ask the organizer for a new link.",
    });
  if (user.id === plan.ownerId && body.response === "declined")
    return reply
      .code(400)
      .send({ error: "The organizer cannot decline their own plan." });
  plan.responses.set(user.id, body.response);
  if (body.response === "joined" && !plan.memberIds.includes(user.id))
    plan.memberIds.push(user.id);
  if (body.response === "declined" && plan.memberIds.includes(user.id))
    removePlanMemberFromMemory(plan, user.id);
  else if (body.response === "declined")
    plan.responses.set(user.id, "declined");
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/leave", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = database && isUuid(body.userId)
    ? await findUserInDatabase(body.userId)
    : database
      ? undefined
      : getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before leaving this plan." });
  if (database) {
    if (!isUuid(planId)) return reply.code(404).send({ error: "Plan not found." });
    const result = await removePlanMemberInDatabase({
      planId, actorId: user.id, memberId: user.id,
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { left: true };
  }
  const plan = plans.get(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (user.id === plan.ownerId)
    return reply.code(409).send({ error: "The organizer cannot leave their plan." });
  if (!removePlanMemberFromMemory(plan, user.id))
    return reply.code(404).send({ error: "You are no longer a member of this plan." });
  return { left: true };
});

app.post("/plans/:planId/members/:memberId/remove", async (request, reply) => {
  const { planId, memberId } = request.params as { planId: string; memberId: string };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = database && isUuid(body.userId)
    ? await findUserInDatabase(body.userId)
    : database
      ? undefined
      : getUser(body.userId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before managing members." });
  if (database) {
    if (!isUuid(planId) || !isUuid(memberId))
      return reply.code(404).send({ error: "Plan or member not found." });
    const result = await removePlanMemberInDatabase({
      planId, actorId: user.id, memberId,
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  const plan = plans.get(planId);
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (user.id !== plan.ownerId)
    return reply.code(403).send({ error: "Only the organizer can remove another member." });
  if (memberId === plan.ownerId)
    return reply.code(409).send({ error: "The organizer cannot be removed from their plan." });
  if (!removePlanMemberFromMemory(plan, memberId))
    return reply.code(404).send({ error: "This member is no longer in the plan." });
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/finalize", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    date?: unknown;
    optionId?: unknown;
    eventTime?: unknown;
    eventLocation?: unknown;
  }>(request);
  const user = database
    ? isUuid(body.userId) ? await findUserInDatabase(body.userId) : undefined
    : getUser(body.userId);
  const plan = database
    ? isUuid(planId) ? await findPlanInDatabase(planId) : undefined
    : plans.get(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before finalizing this plan." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only the organizer can finalize this plan." });
  if (plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "This plan has already been finalized." });
  if (
    !validDate(body.date) ||
    (plan.dateMode === "fixed"
      ? body.date !== plan.fixedDate
      : !plan.dates.includes(body.date))
  )
    return reply.code(400).send({ error: "Choose a date from this plan." });
  if (
    plan.dateMode === "poll" &&
    ![...plan.availability.values()].some((dates) =>
      dates.has(body.date as string),
    )
  )
    return reply
      .code(400)
      .send({ error: "Choose a date that received a vote." });
  const optionId = typeof body.optionId === "string" ? body.optionId : "";
  const option = plan.options.find((item) => item.id === optionId);
  if (!option)
    return reply
      .code(400)
      .send({ error: "Choose a plan idea from the group vote." });
  const ideaVoteCount = [...plan.optionVotes.values()].filter(
    (vote) => vote === optionId,
  ).length;
  if (!ideaVoteCount)
    return reply
      .code(400)
      .send({ error: "Choose a plan idea that received a vote." });
  const eventTime =
    typeof body.eventTime === "string" ? body.eventTime.trim() : "";
  const eventLocation =
    typeof body.eventLocation === "string" ? body.eventLocation.trim() : "";
  if (eventTime && !/^(0?[1-9]|1[0-2]):[0-5][0-9] (AM|PM)$/i.test(eventTime))
    return reply
      .code(400)
      .send({ error: "Choose a valid time with AM or PM." });
  const finalEventTime = eventTime ? eventTimeValue(eventTime) : undefined;
  if (plan.dateMode === "poll") {
    const votedTime = finalEventTime;
    if (!votedTime || !plan.timeSuggestions.includes(votedTime))
      return reply.code(400).send({ error: "Choose a suggested time." });
    if (
      ![...plan.timeAvailability.values()].some((times) => times.has(votedTime))
    )
      return reply
        .code(400)
        .send({ error: "Choose a time that received a vote." });
  }
  if (eventLocation.length > 160)
    return reply
      .code(400)
      .send({ error: "Keep the event location under 160 characters." });
  const finalLocation = eventLocation || option.location;
  if (database) {
    if (!isUuid(optionId))
      return reply.code(400).send({ error: "Choose a plan idea from the group vote." });
    const result = await finalizePlanInDatabase({
      planId,
      userId: user.id,
      date: body.date,
      optionId,
      ...(finalEventTime ? { eventTime: finalEventTime } : {}),
      ...(finalLocation ? { eventLocation: finalLocation } : {}),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  plan.finalDate = body.date;
  plan.finalOptionId = optionId;
  if (eventTime) plan.eventTime = eventTime;
  else delete plan.eventTime;
  if (finalLocation) plan.eventLocation = finalLocation;
  else delete plan.eventLocation;
  plan.finalizedAt = new Date().toISOString();
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/delete", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{ userId?: unknown }>(request);
  const user = database
    ? isUuid(body.userId) ? await findUserInDatabase(body.userId) : undefined
    : getUser(body.userId);
  const plan = database
    ? isUuid(planId) ? await findPlanInDatabase(planId) : undefined
    : plans.get(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before deleting this event." });
  if (!plan)
    return reply
      .code(404)
      .send({ error: "This event has already been deleted." });
  if (plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only the event owner can delete this event." });
  if (database) {
    const result = await deletePlanInDatabase({ planId, userId: user.id });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return result;
  }
  plans.delete(planId);
  return { deleted: true };
});

app.post("/plans/:planId/event/edit", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    eventTime?: unknown;
    eventLocation?: unknown;
  }>(request);
  const user = database
    ? isUuid(body.userId) ? await findUserInDatabase(body.userId) : undefined
    : getUser(body.userId);
  const plan = database
    ? isUuid(planId) ? await findPlanInDatabase(planId) : undefined
    : plans.get(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before editing event details." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (plan.ownerId !== user.id)
    return reply
      .code(403)
      .send({ error: "Only the organizer can edit event details." });
  if (!plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "Finalize the plan before editing event details." });
  const eventTime =
    typeof body.eventTime === "string" ? body.eventTime.trim() : "";
  const eventLocation =
    typeof body.eventLocation === "string" ? body.eventLocation.trim() : "";
  if (eventTime && !/^(0?[1-9]|1[0-2]):[0-5][0-9] (AM|PM)$/i.test(eventTime))
    return reply
      .code(400)
      .send({ error: "Choose a valid time with AM or PM." });
  const finalEventTime = eventTime ? eventTimeValue(eventTime) : undefined;
  if (eventLocation.length > 160)
    return reply
      .code(400)
      .send({ error: "Keep the event location under 160 characters." });
  if (database) {
    const result = await editFinalEventInDatabase({
      planId,
      userId: user.id,
      ...(finalEventTime ? { eventTime: finalEventTime } : {}),
      ...(eventLocation ? { eventLocation } : {}),
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  if (eventTime) plan.eventTime = eventTime;
  else delete plan.eventTime;
  if (eventLocation) plan.eventLocation = eventLocation;
  else delete plan.eventLocation;
  return { plan: publicPlan(plan, user.id, true) };
});
