/** Contribution and proof endpoints. */
import { app } from "../app.js";
import { plans, publicPlan, bodyOf, getUser } from "../domain.js";
import type { Plan, SettlementPayment } from "../domain.js";
import { randomUUID } from "node:crypto";
import { database } from "../database.js";
import {
  findPlanInDatabase,
  findPlanPaymentProofInDatabase,
  findProofInDatabase,
  findUserInDatabase,
  isUuid,
  saveContributionInDatabase,
  savePlanPaymentInDatabase,
  verifyPlanPaymentInDatabase,
} from "../repositories/planRepository.js";

async function resolveUser(userId: unknown) {
  if (!database) return getUser(userId);
  return isUuid(userId) ? findUserInDatabase(userId) : undefined;
}

async function resolvePlan(planId: string): Promise<Plan | undefined> {
  if (!database) return plans.get(planId);
  return isUuid(planId) ? findPlanInDatabase(planId) : undefined;
}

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
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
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
  let proof: { name: string; contentType: string; bytes: Buffer } | undefined;
  const removeProof = body.proofDataUrl === null || body.proofDataUrl === "";
  if (removeProof) {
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
    const mime = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(body.proofDataUrl)?.[1];
    if (!mime)
      return reply.code(400).send({ error: "Upload a PNG, JPEG, or WebP image." });
    proof = {
      name: proofImageName,
      contentType: mime,
      bytes: Buffer.from(encodedImage, "base64"),
    };
  }
  if (database) {
    const result = await saveContributionInDatabase({
      planId,
      userId: user.id,
      memberId,
      amount: body.amount,
      status: body.status,
      ...(proof ? { proof } : {}),
      removeProof,
    });
    if ("status" in result)
      return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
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

app.post("/plans/:planId/payments", async (request, reply) => {
  const { planId } = request.params as { planId: string };
  const body = bodyOf<{
    userId?: unknown; paymentId?: unknown; payerId?: unknown; recipientId?: unknown; amount?: unknown;
    status?: unknown; proofDataUrl?: unknown; proofImageName?: unknown;
  }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user) return reply.code(401).send({ error: "Sign in before recording a payment." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.finalizedAt) return reply.code(409).send({ error: "Finalize the plan before recording reimbursements." });
  if (!plan.memberIds.includes(user.id)) return reply.code(403).send({ error: "Join this plan before recording a payment." });
  const payerId = typeof body.payerId === "string" ? body.payerId : user.id;
  // An omitted recipient means this was paid into the shared fund.
  const recipientId = typeof body.recipientId === "string" && body.recipientId
    ? body.recipientId
    : null;
  const amount = body.amount;
  const status = body.status;
  const paymentId = body.paymentId === undefined ? undefined : body.paymentId;
  if (paymentId !== undefined && (typeof paymentId !== "string" || !isUuid(paymentId)))
    return reply.code(400).send({ error: "Choose a valid payment record." });
  if (payerId !== user.id && user.id !== plan.ownerId)
    return reply.code(403).send({ error: "Only the payer or planner can update this payment." });
  if (!plan.memberIds.includes(payerId) || (recipientId && !plan.memberIds.includes(recipientId)) || payerId === recipientId)
    return reply.code(400).send({
      error: payerId === recipientId
        ? "Choose a different recipient, or leave it blank for the shared fund."
        : "Choose a current plan member as the payer and recipient.",
    });
  if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 100000000)
    return reply.code(400).send({ error: "Enter a payment amount greater than zero." });
  if (status !== "unmarked" && status !== "marked_paid")
    return reply.code(400).send({ error: "Choose a valid payment status." });
  let proof: { name: string; contentType: string; bytes: Buffer } | undefined;
  const removeProof = body.proofDataUrl === null || body.proofDataUrl === "";
  if (!removeProof && body.proofDataUrl !== undefined) {
    if (typeof body.proofDataUrl !== "string" || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(body.proofDataUrl))
      return reply.code(400).send({ error: "Upload a PNG, JPEG, or WebP image." });
    const encoded = body.proofDataUrl.split(",")[1] ?? "";
    if (Buffer.byteLength(encoded, "base64") > 2 * 1024 * 1024)
      return reply.code(413).send({ error: "Keep proof photos under 2 MB." });
    const contentType = /^data:(image\/(?:png|jpeg|webp));base64,/.exec(body.proofDataUrl)?.[1];
    if (!contentType) return reply.code(400).send({ error: "Upload a PNG, JPEG, or WebP image." });
    proof = {
      name: typeof body.proofImageName === "string"
        ? body.proofImageName.replace(/[\\/<>:"|?*]/g, "").slice(0, 120)
        : "Payment proof",
      contentType,
      bytes: Buffer.from(encoded, "base64"),
    };
  }
  if (database) {
    const result = await savePlanPaymentInDatabase({
      planId, actorId: user.id,
      ...(typeof paymentId === "string" ? { paymentId } : {}),
      payerId, recipientId, amount,
      status: status as SettlementPayment["status"],
      ...(proof ? { proof } : {}), removeProof,
    });
    if ("status" in result) return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  const previous = paymentId ? plan.payments.get(paymentId) : undefined;
  if (paymentId && !previous) return reply.code(404).send({ error: "Payment record not found." });
  const payment = {
    id: previous?.id ?? randomUUID(), payerId, recipientId, amount,
    status: status as SettlementPayment["status"],
    updatedAt: new Date().toISOString(),
    ...(proof ? { proofDataUrl: body.proofDataUrl as string, proofImageName: proof.name } : {}),
    ...(!proof && !removeProof && previous?.proofDataUrl
      ? { proofDataUrl: previous.proofDataUrl, proofImageName: previous.proofImageName }
      : {}),
  } satisfies SettlementPayment;
  plan.payments.set(payment.id, payment);
  return { plan: publicPlan(plan, user.id, true) };
});

app.post("/plans/:planId/payments/:paymentId/verify", async (request, reply) => {
  const { planId, paymentId } = request.params as { planId: string; paymentId: string };
  const body = bodyOf<{ userId?: unknown; verified?: unknown }>(request);
  const user = await resolveUser(body.userId);
  const plan = await resolvePlan(planId);
  if (!user) return reply.code(401).send({ error: "Sign in before reviewing payments." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (user.id !== plan.ownerId) return reply.code(403).send({ error: "Only the planner can verify a payment." });
  if (typeof body.verified !== "boolean") return reply.code(400).send({ error: "Choose whether this payment is verified." });
  if (database) {
    if (!isUuid(paymentId)) return reply.code(404).send({ error: "Payment record not found." });
    const result = await verifyPlanPaymentInDatabase({ planId, paymentId, actorId: user.id, verified: body.verified });
    if ("status" in result) return reply.code(result.status).send({ error: result.error });
    return { plan: publicPlan(result.plan, user.id, true) };
  }
  const payment = plan.payments.get(paymentId);
  if (!payment) return reply.code(404).send({ error: "Payment record not found." });
  if (body.verified && payment.status !== "marked_paid")
    return reply.code(409).send({ error: "The payer must mark this payment paid first." });
  if (body.verified) {
    if (!payment.proofDataUrl)
      return reply.code(409).send({ error: "Add a proof photo before verifying this payment." });
    payment.verifiedAt = new Date().toISOString();
    payment.verifiedById = user.id;
  } else {
    delete payment.verifiedAt;
    delete payment.verifiedById;
  }
  return { plan: publicPlan(plan, user.id, true) };
});

app.get("/plans/:planId/payments/:paymentId/proof", async (request, reply) => {
  const { planId, paymentId } = request.params as { planId: string; paymentId: string };
  const { viewerId } = request.query as { viewerId?: string };
  const user = await resolveUser(viewerId);
  const plan = await resolvePlan(planId);
  if (!user) return reply.code(401).send({ error: "Sign in to view proof." });
  if (!plan) return reply.code(404).send({ error: "Plan not found." });
  if (!plan.memberIds.includes(user.id)) return reply.code(403).send({ error: "Join the plan to view payment proof." });
  const payment = plan.payments.get(paymentId);
  if (!payment) return reply.code(404).send({ error: "Payment record not found." });
  if (database) {
    if (!isUuid(paymentId)) return reply.code(404).send({ error: "No proof photo was added." });
    const proof = await findPlanPaymentProofInDatabase(paymentId);
    return proof ?? reply.code(404).send({ error: "No proof photo was added." });
  }
  return payment.proofDataUrl
    ? { dataUrl: payment.proofDataUrl, name: payment.proofImageName }
    : reply.code(404).send({ error: "No proof photo was added." });
});

app.get(
  "/plans/:planId/contributions/:memberId/proof",
  async (request, reply) => {
    const { planId, memberId } = request.params as {
      planId: string;
      memberId: string;
    };
    const { viewerId } = request.query as { viewerId?: string };
    const user = await resolveUser(viewerId);
    const plan = await resolvePlan(planId);
    if (!user) return reply.code(401).send({ error: "Sign in to view proof." });
    if (!plan) return reply.code(404).send({ error: "Plan not found." });
    if (!plan.memberIds.includes(user.id) || !plan.memberIds.includes(memberId))
      return reply
        .code(403)
        .send({ error: "Join the plan to view its payment updates." });
    if (database) {
      if (!isUuid(memberId))
        return reply.code(404).send({ error: "No proof photo was added." });
      const proof = await findProofInDatabase(planId, memberId);
      if (!proof)
        return reply.code(404).send({ error: "No proof photo was added." });
      return proof;
    }
    const contribution = plan.contributions.get(memberId);
    if (!contribution?.proofDataUrl)
      return reply.code(404).send({ error: "No proof photo was added." });
    return {
      dataUrl: contribution.proofDataUrl,
      name: contribution.proofImageName,
    };
  },
);
