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
