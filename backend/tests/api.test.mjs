import assert from "node:assert/strict";
import { after, test } from "node:test";

// These integration checks intentionally exercise the in-memory local mode.
process.env.NODE_ENV = "test";
for (const key of [
  "DATABASE_URL",
  "SUPABASE_URL",
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
]) {
  delete process.env[key];
}

const { app } = await import("../src/app.ts");
await import("../src/routes/identity.ts");
await import("../src/routes/plans.ts");
await import("../src/routes/costs.ts");
const { plans } = await import("../src/domain.ts");

after(async () => {
  await app.close();
});

test("plan creation is idempotent, member-scoped, and legacy groups are retired", async () => {
  const retiredGroups = await app.inject({ method: "GET", url: "/groups" });
  assert.equal(retiredGroups.statusCode, 404);

  const missingKey = await app.inject({
    method: "POST",
    url: "/plans",
    payload: { title: "Picnic day", dateMode: "poll", dates: [] },
  });
  assert.equal(missingKey.statusCode, 400);
  assert.match(missingKey.json().error, /Idempotency-Key/);

  const ownerResponse = await app.inject({
    method: "POST",
    url: "/dev/sign-in",
    payload: { displayName: "Plan Owner", email: "owner@example.test" },
  });
  assert.equal(ownerResponse.statusCode, 200);
  const owner = ownerResponse.json().user;

  const planInput = {
    userId: owner.id,
    title: "Picnic day",
    note: "Bring snacks",
    dateMode: "poll",
    dates: [],
  };
  const create = () => app.inject({
    method: "POST",
    url: "/plans",
    headers: { "Idempotency-Key": "api-test-plan-001" },
    payload: planInput,
  });

  const created = await create();
  assert.equal(created.statusCode, 201);
  const planId = created.json().plan.id;
  const replay = await create();
  assert.equal(replay.statusCode, 201);
  assert.equal(replay.json().plan.id, planId);

  const changedPayload = await app.inject({
    method: "POST",
    url: "/plans",
    headers: { "Idempotency-Key": "api-test-plan-001" },
    payload: { ...planInput, title: "Different picnic" },
  });
  assert.equal(changedPayload.statusCode, 409);

  const guestResponse = await app.inject({
    method: "POST",
    url: "/dev/sign-in",
    payload: { displayName: "Plan Guest", email: "guest@example.test" },
  });
  const guest = guestResponse.json().user;
  const forbidden = await app.inject({
    method: "GET",
    url: `/plans/${planId}?userId=${encodeURIComponent(guest.id)}`,
  });
  assert.equal(forbidden.statusCode, 403);

  const listed = await app.inject({
    method: "GET",
    url: `/plans?userId=${encodeURIComponent(owner.id)}`,
  });
  assert.equal(listed.statusCode, 200);
  assert.equal(listed.json().plans.length, 1);
});


test("shared costs validate and return assignee and planned/paid status", async () => {
  const suffix = Date.now();
  const ownerResponse = await app.inject({
    method: "POST",
    url: "/dev/sign-in",
    payload: { displayName: "Cost Owner", email: `cost-owner-${suffix}@example.test` },
  });
  const owner = ownerResponse.json().user;
  const planResponse = await app.inject({
    method: "POST",
    url: "/plans",
    headers: { "Idempotency-Key": `cost-plan-${suffix}` },
    payload: {
      userId: owner.id,
      title: "Shared cost test",
      note: "",
      dateMode: "poll",
      dates: [],
    },
  });
  assert.equal(planResponse.statusCode, 201);
  const planId = planResponse.json().plan.id;
  const plan = plans.get(planId);
  assert.ok(plan);
  plan.finalizedAt = new Date().toISOString();

  const invalidAssignee = await app.inject({
    method: "POST",
    url: `/plans/${planId}/costs`,
    payload: {
      userId: owner.id,
      title: "Boat rental",
      amount: 1200,
      responsibleId: "not-a-plan-member",
    },
  });
  assert.equal(invalidAssignee.statusCode, 400);

  const created = await app.inject({
    method: "POST",
    url: `/plans/${planId}/costs`,
    payload: {
      userId: owner.id,
      title: "Boat rental",
      amount: 1200,
      responsibleId: owner.id,
      status: "planned",
    },
  });
  assert.equal(created.statusCode, 201);
  const cost = created.json().plan.costs[0];
  assert.equal(cost.responsibleId, owner.id);
  assert.equal(cost.responsibleName, "Cost Owner");
  assert.equal(cost.status, "planned");

  const edited = await app.inject({
    method: "POST",
    url: `/plans/${planId}/costs/${cost.id}/edit`,
    payload: {
      userId: owner.id,
      title: "Boat rental",
      amount: 1200,
      responsibleId: "",
      status: "paid",
    },
  });
  assert.equal(edited.statusCode, 200);
  assert.equal(edited.json().plan.costs[0].responsibleId, undefined);
  assert.equal(edited.json().plan.costs[0].status, "paid");
});
