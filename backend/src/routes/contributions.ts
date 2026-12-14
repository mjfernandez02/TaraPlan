/** Contribution and proof endpoints. */
import { app } from "../app.js";
import { plans, publicPlan, bodyOf, getUser } from "../domain.js";
import type { Plan } from "../domain.js";

app.post("/plans/:planId/contribution", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown;
    memberId?: unknown;
    amount?: unknown;
    status?: unknown;
    proofDataUrl?: unknown;
    proofImageName?: unknown;
  }>(request);
  const user = getUser(body.userId);
  const plan = plans.get(planId);
  if (!user)
    return reply
      .code(401)
      .send({ error: "Sign in before adding a contribution." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.finalizedAt)
    return reply
      .code(409)
      .send({ error: "Finalize the plan before tracking contributions." });
  if (!plan.memberIds.includes(user.id))
    return reply
      .code(403)
      .send({ error: "Join this plan before updating a contribution." });
  const memberId = typeof body.memberId === "string" ? body.memberId : user.id;
  if (!plan.memberIds.includes(memberId))
    return reply.code(400).send({ error: "Choose a person in this group." });
  if (memberId !== user.id && user.id !== plan.ownerId)
    return reply
      .code(403)
      .send({ error: "Only the organizer can add someone else." });
  if (
    typeof body.amount !== "number" ||
    !Number.isFinite(body.amount) ||
    body.amount < 0 ||
    body.amount > 100000000
  )
    return reply
      .code(400)
      .send({ error: "Enter a valid contribution amount." });
  if (body.status !== "unmarked" && body.status !== "marked_paid")
    return reply.code(400).send({ error: "Choose a valid payment update." });
  const previous = plan.contributions.get(memberId);
  let proofDataUrl = previous?.proofDataUrl;
  let proofImageName = previous?.proofImageName;
  if (body.proofDataUrl === null || body.proofDataUrl === "") {
    proofDataUrl = undefined;
    proofImageName = undefined;
  } else if (body.proofDataUrl !== undefined) {
    if (
      typeof body.proofDataUrl !== "string" ||
      !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(
        body.proofDataUrl,
      )
    )
      return reply
        .code(400)
        .send({ error: "Upload a PNG, JPEG, or WebP image." });
    const encodedImage = body.proofDataUrl.split(",")[1] ?? "";
    if (Buffer.byteLength(encodedImage, "base64") > 2 * 1024 * 1024)
      return reply.code(413).send({ error: "Keep proof photos under 2 MB." });
    proofDataUrl = body.proofDataUrl;
    proofImageName =
      typeof body.proofImageName === "string"
        ? body.proofImageName.replace(/[\\/<>:"|?*]/g, "").slice(0, 120)
        : "Payment proof";
  }
  plan.contributions.set(memberId, {
    amount: body.amount,
    status: body.status,
    ...(proofDataUrl ? { proofDataUrl } : {}),
    ...(proofImageName ? { proofImageName } : {}),
    updatedAt: new Date().toISOString(),
  });
  return { plan: publicPlan(plan, user.id, true) };
});

app.get(
  "/plans/:planId/contributions/:memberId/proof",
  async (request, reply) => {
    const { planId, memberId } = request.params as {
      planId: string;
      memberId: string;
    };
    const { viewerId } = request.query as { viewerId?: string };
    const user = getUser(viewerId);
    const plan = plans.get(planId);
    if (!user) return reply.code(401).send({ error: "Sign in to view proof." });
    if (!plan) return reply.code(404).send({ error: "Plan not found." });
    if (!plan.memberIds.includes(user.id) || !plan.memberIds.includes(memberId))
      return reply
        .code(403)
        .send({ error: "Join the plan to view its payment updates." });
    const contribution = plan.contributions.get(memberId);
    if (!contribution?.proofDataUrl)
      return reply.code(404).send({ error: "No proof photo was added." });
    return {
      dataUrl: contribution.proofDataUrl,
      name: contribution.proofImageName,
    };
  },
);
