import { randomBytes, randomUUID } from "node:crypto";
import { database } from "../database.js";
import type {
  Contribution,
  CostItem,
  SettlementPayment,
  NeedItem,
  Plan,
  PlanOption,
  PlanResponse,
  User,
} from "../domain.js";
import { users, emailIndex, plans } from "../domain.js";

export function isUuid(value: unknown): value is string {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

type PlanRow = {
  id: string;
  title: string;
  note: string;
  date_mode: "poll" | "fixed";
  fixed_date: Date | string | null;
  voting_deadline: Date | string | null;
  created_at: Date | string;
  owner_id: string;
  owner_name: string;
  owner_email: string;
  invite_token: string;
  finalized_at: Date | string | null;
  final_date: Date | string | null;
  final_option_id: string | null;
  event_time: string | null;
  event_location: string | null;
};

function dateText(value: Date | string | null): string | undefined {
  if (value === null) return undefined;
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

function timestamp(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function displayTime(value: string): string {
  const match = /^(\d{2}):(\d{2})/.exec(value);
  if (!match?.[1] || !match[2]) return value;
  const hour24 = Number(match[1]);
  const suffix = hour24 >= 12 ? "PM" : "AM";
  const hour12 = hour24 % 12 || 12;
  return `${String(hour12).padStart(2, "0")}:${match[2]} ${suffix}`;
}

function cacheUser(user: User) {
  users.set(user.id, user);
  emailIndex.set(user.email, user.id);
}

async function queryPlanRow(planId: string) {
  if (!database) return undefined;
  const result = await database.query<PlanRow>(
    `SELECT p.*, u.display_name AS owner_name, u.email AS owner_email
       FROM plans p JOIN app_users u ON u.id = p.owner_id
      WHERE p.id = $1`,
    [planId],
  );
  return result.rows[0];
}

/** Reads one plan and its related records into the API's existing response model. */
export async function findPlanInDatabase(planId: string): Promise<Plan | undefined> {
  if (!database) return undefined;
  const row = await queryPlanRow(planId);
  if (!row) return undefined;

  const [membersResult, datesResult, dateRepliesResult, responsesResult,
    timeSuggestionsResult, timeRepliesResult, optionsResult, votesResult,
    needsResult, costsResult, contributionsResult, paymentsResult] = await Promise.all([
    database.query<{ id: string; display_name: string; email: string }>(
      `SELECT u.id, u.display_name, u.email
         FROM plan_members pm JOIN app_users u ON u.id = pm.user_id
        WHERE pm.plan_id = $1 ORDER BY pm.joined_at`, [planId]),
    database.query<{ local_date: Date | string }>(
      "SELECT local_date FROM plan_dates WHERE plan_id = $1 ORDER BY local_date", [planId]),
    database.query<{ user_id: string; local_date: Date | string }>(
      "SELECT user_id, local_date FROM date_availability WHERE plan_id = $1", [planId]),
    database.query<{ user_id: string; response: PlanResponse }>(
      "SELECT user_id, response FROM invitation_responses WHERE plan_id = $1", [planId]),
    database.query<{ local_time: string; suggested_by: string; suggested_by_name: string }>(
      `SELECT ts.local_time::text AS local_time, ts.suggested_by,
              u.display_name AS suggested_by_name
         FROM time_suggestions ts
         JOIN app_users u ON u.id = ts.suggested_by
        WHERE ts.plan_id = $1
        ORDER BY ts.local_time`, [planId]),
    database.query<{ user_id: string; local_time: string }>(
      "SELECT user_id, local_time::text AS local_time FROM time_availability WHERE plan_id = $1", [planId]),
    database.query<{
      id: string; title: string; description: string; location: string;
      estimated_cost_per_person: string | null; created_by: string;
      created_by_name: string; created_at: Date | string;
    }>(
      `SELECT o.*, u.display_name AS created_by_name FROM plan_options o
         JOIN app_users u ON u.id = o.created_by WHERE o.plan_id = $1
        ORDER BY o.created_at`, [planId]),
    database.query<{ option_id: string; user_id: string }>(
      "SELECT option_id, user_id FROM option_votes WHERE plan_id = $1", [planId]),
    database.query<{
      id: string; title: string; details: string; responsible_id: string | null;
      status: NeedItem["status"]; created_by: string; created_by_name: string;
      responsible_name: string | null; created_at: Date | string;
    }>(
      `SELECT n.*, creator.display_name AS created_by_name,
              responsible.display_name AS responsible_name
         FROM plan_needs n JOIN app_users creator ON creator.id = n.created_by
         LEFT JOIN app_users responsible ON responsible.id = n.responsible_id
        WHERE n.plan_id = $1 ORDER BY n.created_at`, [planId]),
    database.query<{
      id: string; title: string; amount: string; responsible_id: string | null;
      responsible_name: string | null; paid_by_id: string | null; paid_by_name: string | null;
      created_by: string; created_by_name: string;
      created_at: Date | string;
    }>(
      `SELECT c.*, u.display_name AS created_by_name,
              responsible.display_name AS responsible_name,
              payer.display_name AS paid_by_name FROM plan_costs c
         JOIN app_users u ON u.id = c.created_by
         LEFT JOIN app_users responsible ON responsible.id = c.responsible_id
         LEFT JOIN app_users payer ON payer.id = c.paid_by_id
        WHERE c.plan_id = $1
        ORDER BY c.created_at`, [planId]),
    database.query<{
      user_id: string; display_name: string; amount: string;
      status: Contribution["status"]; proof_image_name: string | null;
      updated_at: Date | string;
    }>(
      `SELECT c.user_id, u.display_name, c.amount, c.status, c.updated_at,
              proof.original_name AS proof_image_name
         FROM member_contributions c JOIN app_users u ON u.id = c.user_id
         LEFT JOIN proof_assets proof ON proof.plan_id = c.plan_id AND proof.user_id = c.user_id
        WHERE c.plan_id = $1`, [planId]),
    database.query<{
      id: string; payer_id: string; payer_name: string; recipient_id: string | null;
      recipient_name: string | null; amount: string; status: SettlementPayment["status"];
      verified_at: Date | string | null; verified_by: string | null;
      proof_image_name: string | null; updated_at: Date | string;
    }>(
      `SELECT payment.*, payer.display_name AS payer_name,
              recipient.display_name AS recipient_name,
              proof.original_name AS proof_image_name
         FROM plan_payments payment
         JOIN app_users payer ON payer.id = payment.payer_id
         LEFT JOIN app_users recipient ON recipient.id = payment.recipient_id
         LEFT JOIN plan_payment_proofs proof ON proof.payment_id = payment.id
        WHERE payment.plan_id = $1 ORDER BY payment.updated_at`, [planId]),
  ]);

  const owner: User = {
    id: row.owner_id,
    displayName: row.owner_name,
    email: row.owner_email,
  };
  cacheUser(owner);
  const memberIds = membersResult.rows.map((member) => {
    cacheUser({ id: member.id, displayName: member.display_name, email: member.email });
    return member.id;
  });
  for (const option of optionsResult.rows) {
    const member = membersResult.rows.find((item) => item.id === option.created_by);
    if (member) cacheUser({ id: member.id, displayName: option.created_by_name, email: member.email });
  }

  const dateAvailability = new Map<string, Set<string>>();
  for (const item of dateRepliesResult.rows) {
    const values = dateAvailability.get(item.user_id) ?? new Set<string>();
    values.add(dateText(item.local_date)!);
    dateAvailability.set(item.user_id, values);
  }
  const timeAvailability = new Map<string, Set<string>>();
  for (const item of timeRepliesResult.rows) {
    const values = timeAvailability.get(item.user_id) ?? new Set<string>();
    values.add(item.local_time.slice(0, 5));
    timeAvailability.set(item.user_id, values);
  }
  const responses = new Map<string, PlanResponse>();
  for (const item of responsesResult.rows) responses.set(item.user_id, item.response);
  const optionVotes = new Map<string, string>();
  for (const item of votesResult.rows) optionVotes.set(item.user_id, item.option_id);

  const plan: Plan = {
    id: row.id,
    title: row.title,
    note: row.note,
    dateMode: row.date_mode,
    dates: datesResult.rows.map((item) => dateText(item.local_date)!),
    createdAt: timestamp(row.created_at),
    ownerId: row.owner_id,
    inviteToken: row.invite_token,
    memberIds,
    responses,
    availability: dateAvailability,
    timeAvailability,
    timeSuggestions: timeSuggestionsResult.rows.map((item) => item.local_time.slice(0, 5)),
    timeSuggestionDetails: timeSuggestionsResult.rows.map((item) => ({
      time: item.local_time.slice(0, 5),
      suggestedById: item.suggested_by,
      suggestedByName: item.suggested_by_name,
    })),
    options: optionsResult.rows.map((item): PlanOption => ({
      id: item.id,
      title: item.title,
      description: item.description,
      location: item.location,
      ...(item.estimated_cost_per_person !== null
        ? { estimatedCostPerPerson: Number(item.estimated_cost_per_person) }
        : {}),
      createdById: item.created_by,
      createdAt: timestamp(item.created_at),
    })),
    optionVotes,
    needs: needsResult.rows.map((item) => ({
      id: item.id,
      title: item.title,
      details: item.details,
      ...(item.responsible_id ? { responsibleId: item.responsible_id } : {}),
      status: item.status,
      createdById: item.created_by,
      createdAt: timestamp(item.created_at),
    })),
    costs: costsResult.rows.map((item) => ({
      id: item.id,
      title: item.title,
      amount: Number(item.amount),
      ...(item.responsible_id ? { responsibleId: item.responsible_id } : {}),
      ...(item.responsible_name ? { responsibleName: item.responsible_name } : {}),
      ...(item.paid_by_id ? { paidById: item.paid_by_id } : {}),
      ...(item.paid_by_name ? { paidByName: item.paid_by_name } : {}),
      createdById: item.created_by,
      createdAt: timestamp(item.created_at),
    })),
    contributions: new Map(contributionsResult.rows.map((item) => [item.user_id, {
      amount: Number(item.amount),
      status: item.status,
      ...(item.proof_image_name ? { proofImageName: item.proof_image_name } : {}),
      updatedAt: timestamp(item.updated_at),
    }])),
    payments: new Map(paymentsResult.rows.map((item) => [item.id, {
      id: item.id,
      payerId: item.payer_id,
      payerName: item.payer_name,
      recipientId: item.recipient_id,
      ...(item.recipient_name ? { recipientName: item.recipient_name } : {}),
      amount: Number(item.amount),
      status: item.status,
      ...(item.verified_at ? { verifiedAt: timestamp(item.verified_at) } : {}),
      ...(item.verified_by ? { verifiedById: item.verified_by } : {}),
      ...(item.proof_image_name ? { proofImageName: item.proof_image_name } : {}),
      updatedAt: timestamp(item.updated_at),
    }])),
    ...(row.fixed_date ? { fixedDate: dateText(row.fixed_date)! } : {}),
    ...(row.voting_deadline ? { votingDeadline: dateText(row.voting_deadline)! } : {}),
    ...(row.finalized_at ? { finalizedAt: timestamp(row.finalized_at) } : {}),
    ...(row.final_date ? { finalDate: dateText(row.final_date)! } : {}),
    ...(row.final_option_id ? { finalOptionId: row.final_option_id } : {}),
    ...(row.event_time ? { eventTime: displayTime(row.event_time) } : {}),
    ...(row.event_location ? { eventLocation: row.event_location } : {}),
  };
  plans.set(plan.id, plan);
  return plan;
}

export async function upsertUserInDatabase(displayName: string, email: string): Promise<User> {
  if (!database) throw new Error("Postgres is not configured.");
  const result = await database.query<{ id: string; display_name: string; email: string }>(
    `INSERT INTO app_users (display_name, email) VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET display_name = EXCLUDED.display_name,
       updated_at = now() RETURNING id, display_name, email`,
    [displayName, email],
  );
  const row = result.rows[0]!;
  const user = { id: row.id, displayName: row.display_name, email: row.email };
  cacheUser(user);
  return user;
}

/** Links an Auth-verified Supabase identity to the app profile by immutable subject. */
export async function upsertAuthenticatedUserInDatabase(input: {
  authUserId: string;
  email: string;
  displayName: string;
}): Promise<User> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [input.authUserId],
    );
    const linked = await client.query<{
      id: string; display_name: string; email: string;
    }>(
      "SELECT id, display_name, email FROM app_users WHERE auth_user_id = $1 FOR UPDATE",
      [input.authUserId],
    );
    let row = linked.rows[0];
    if (row && row.email !== input.email) {
      const updated = await client.query<{
        id: string; display_name: string; email: string;
      }>(
        `UPDATE app_users SET email = $2, updated_at = now()
          WHERE id = $1 RETURNING id, display_name, email`,
        [row.id, input.email],
      );
      row = updated.rows[0] ?? row;
    }
    if (!row) {
      const byEmail = await client.query<{
        id: string; display_name: string; email: string; auth_user_id: string | null;
      }>(
        "SELECT id, display_name, email, auth_user_id FROM app_users WHERE lower(email) = $1 FOR UPDATE",
        [input.email],
      );
      const existing = byEmail.rows[0];
      if (existing?.auth_user_id && existing.auth_user_id !== input.authUserId)
        throw new Error("This email is already linked to a different sign-in account.");
      if (existing) {
        const updated = await client.query<{
          id: string; display_name: string; email: string;
        }>(
          `UPDATE app_users SET auth_user_id = $2, updated_at = now()
            WHERE id = $1 RETURNING id, display_name, email`,
          [existing.id, input.authUserId],
        );
        row = updated.rows[0];
      } else {
        const inserted = await client.query<{
          id: string; display_name: string; email: string;
        }>(
          `INSERT INTO app_users (auth_user_id, email, display_name)
           VALUES ($1, $2, $3) RETURNING id, display_name, email`,
          [input.authUserId, input.email, input.displayName],
        );
        row = inserted.rows[0];
      }
    }
    if (!row) throw new Error("Could not create your TaraPlan profile.");
    await client.query("COMMIT");
    const user = { id: row.id, displayName: row.display_name, email: row.email };
    cacheUser(user);
    return user;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function findAuthUserIdInDatabase(userId: string): Promise<string | undefined> {
  if (!database) return undefined;
  const result = await database.query<{ auth_user_id: string | null }>(
    "SELECT auth_user_id FROM app_users WHERE id = $1",
    [userId],
  );
  return result.rows[0]?.auth_user_id ?? undefined;
}

export async function findUserInDatabase(userId: string): Promise<User | undefined> {
  if (!database) return undefined;
  const result = await database.query<{ id: string; display_name: string; email: string }>(
    "SELECT id, display_name, email FROM app_users WHERE id = $1", [userId],
  );
  const row = result.rows[0];
  if (!row) return undefined;
  const user = { id: row.id, displayName: row.display_name, email: row.email };
  cacheUser(user);
  return user;
}

export async function updateUserInDatabase(userId: string, displayName: string): Promise<User | undefined> {
  if (!database) return undefined;
  const result = await database.query<{ id: string; display_name: string; email: string }>(
    `UPDATE app_users SET display_name = $2, updated_at = now()
      WHERE id = $1 RETURNING id, display_name, email`, [userId, displayName],
  );
  const row = result.rows[0];
  if (!row) return undefined;
  const user = { id: row.id, displayName: row.display_name, email: row.email };
  cacheUser(user);
  return user;
}

export async function createPlanInDatabase(input: {
  ownerId: string; title: string; note: string; dateMode: "poll" | "fixed";
  fixedDate?: string; votingDeadline?: string;
}): Promise<Plan> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  const planId = randomUUID();
  const inviteToken = randomBytes(18).toString("base64url");
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO plans (id, title, note, date_mode, fixed_date, voting_deadline, owner_id, invite_token)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [planId, input.title, input.note, input.dateMode, input.fixedDate ?? null,
        input.votingDeadline ?? null, input.ownerId, inviteToken],
    );
    await client.query(
      "INSERT INTO plan_members (plan_id, user_id, role) VALUES ($1, $2, 'owner')",
      [planId, input.ownerId],
    );
    await client.query(
      `INSERT INTO invitation_responses (plan_id, user_id, response)
       VALUES ($1, $2, 'joined')`, [planId, input.ownerId],
    );
    if (input.fixedDate)
      await client.query("INSERT INTO plan_dates (plan_id, local_date) VALUES ($1, $2)",
        [planId, input.fixedDate]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const plan = await findPlanInDatabase(planId);
  if (!plan) throw new Error("The plan was saved but could not be loaded.");
  return plan;
}

/** Updates organizer-controlled plan details before the event is finalized. */
export async function editPlanInDatabase(input: {
  planId: string;
  userId: string;
  title: string;
  note: string;
  dateMode: "poll" | "fixed";
  fixedDate?: string;
  votingDeadline?: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query<{
      owner_id: string;
      date_mode: "poll" | "fixed";
      fixed_date: Date | string | null;
      finalized_at: Date | null;
    }>("SELECT owner_id, date_mode, fixed_date, finalized_at FROM plans WHERE id = $1 FOR UPDATE", [input.planId]);
    const plan = current.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    if (plan.owner_id !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the organizer can edit this plan." };
    }
    if (plan.finalized_at) {
      await client.query("ROLLBACK");
      return { status: 409, error: "A finalized plan cannot be edited here." };
    }

    await client.query(
      `UPDATE plans SET title = $2, note = $3, date_mode = $4, fixed_date = $5,
         voting_deadline = $6, updated_at = now() WHERE id = $1`,
      [input.planId, input.title, input.note, input.dateMode,
        input.dateMode === "fixed" ? input.fixedDate ?? null : null,
        input.dateMode === "poll" ? input.votingDeadline ?? null : null],
    );

    const fixedDateChanged = input.dateMode === "fixed" &&
      dateText(plan.fixed_date) !== input.fixedDate;
    if (plan.date_mode !== input.dateMode || fixedDateChanged) {
      await client.query("DELETE FROM date_availability WHERE plan_id = $1", [input.planId]);
      await client.query("DELETE FROM time_availability WHERE plan_id = $1", [input.planId]);
      await client.query("DELETE FROM plan_dates WHERE plan_id = $1", [input.planId]);
      if (input.dateMode === "fixed" && input.fixedDate) {
        await client.query("INSERT INTO plan_dates (plan_id, local_date) VALUES ($1, $2)",
          [input.planId, input.fixedDate]);
      }
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

/** Reopens a closed date poll; an omitted deadline leaves it open-ended. */
export async function reopenPlanPollInDatabase(input: {
  planId: string;
  userId: string;
  votingDeadline?: string;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query<{
      owner_id: string;
      date_mode: "poll" | "fixed";
      finalized_at: Date | null;
      voting_deadline: Date | string | null;
    }>("SELECT owner_id, date_mode, finalized_at, voting_deadline FROM plans WHERE id = $1 FOR UPDATE", [input.planId]);
    const plan = current.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    if (plan.owner_id !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the organizer can reopen this poll." };
    }
    if (plan.finalized_at) {
      await client.query("ROLLBACK");
      return { status: 409, error: "A finalized plan cannot be reopened." };
    }
    if (plan.date_mode !== "poll") {
      await client.query("ROLLBACK");
      return { status: 409, error: "This plan does not have a date poll." };
    }
    if (!plan.voting_deadline || dateText(plan.voting_deadline)! >= input.today) {
      await client.query("ROLLBACK");
      return { status: 409, error: "This poll is already open." };
    }
    await client.query(
      "UPDATE plans SET voting_deadline = $2, updated_at = now() WHERE id = $1",
      [input.planId, input.votingDeadline ?? null],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function listPlansInDatabase(userId: string): Promise<Plan[]> {
  if (!database) return [];
  const result = await database.query<{ plan_id: string }>(
    `SELECT p.id AS plan_id FROM plans p
       JOIN plan_members pm ON pm.plan_id = p.id
      WHERE pm.user_id = $1 ORDER BY p.created_at DESC`, [userId],
  );
  const plans = await Promise.all(result.rows.map(({ plan_id }) => findPlanInDatabase(plan_id)));
  return plans.filter((plan): plan is Plan => plan !== undefined);
}

export async function findPlanByInviteInDatabase(token: string): Promise<Plan | undefined> {
  if (!database) return undefined;
  const result = await database.query<{ id: string }>(
    "SELECT id FROM plans WHERE invite_token = $1", [token],
  );
  return result.rows[0] ? findPlanInDatabase(result.rows[0].id) : undefined;
}

async function preserveMemberCreatedContent(
  client: import("pg").PoolClient,
  planId: string,
  memberId: string,
  ownerId: string,
) {
  await client.query(
    "UPDATE time_suggestions SET suggested_by = $3 WHERE plan_id = $1 AND suggested_by = $2",
    [planId, memberId, ownerId],
  );
  await client.query(
    "UPDATE plan_options SET created_by = $3 WHERE plan_id = $1 AND created_by = $2",
    [planId, memberId, ownerId],
  );
  await client.query(
    "UPDATE plan_needs SET created_by = $3 WHERE plan_id = $1 AND created_by = $2",
    [planId, memberId, ownerId],
  );
  await client.query(
    "UPDATE plan_costs SET created_by = $3 WHERE plan_id = $1 AND created_by = $2",
    [planId, memberId, ownerId],
  );
}

export async function respondToInviteInDatabase(
  planId: string, userId: string, response: PlanResponse,
): Promise<{ plan?: Plan; ownerId?: string }> {
  if (!database) return {};
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const planResult = await client.query<{ owner_id: string }>(
      "SELECT owner_id FROM plans WHERE id = $1 FOR UPDATE", [planId],
    );
    const planRow = planResult.rows[0];
    if (!planRow) {
      await client.query("ROLLBACK");
      return {};
    }
    await client.query(
      `INSERT INTO invitation_responses (plan_id, user_id, response, responded_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (plan_id, user_id) DO UPDATE
         SET response = EXCLUDED.response, responded_at = now()`,
      [planId, userId, response],
    );
    if (response === "joined") {
      await client.query(
        `INSERT INTO plan_members (plan_id, user_id, role) VALUES ($1, $2, 'member')
         ON CONFLICT (plan_id, user_id) DO NOTHING`, [planId, userId],
      );
    } else {
      await preserveMemberCreatedContent(client, planId, userId, planRow.owner_id);
      await client.query(
        "DELETE FROM plan_members WHERE plan_id = $1 AND user_id = $2",
        [planId, userId],
      );
    }
    await client.query("COMMIT");
    const plan = await findPlanInDatabase(planId);
    return plan
      ? { ownerId: planRow.owner_id, plan }
      : { ownerId: planRow.owner_id };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

type MemberRemovalResult =
  | { plan: Plan }
  | { status: 403 | 404 | 409; error: string };

/** Removes a member atomically; shared entries remain attributed to the organizer. */
export async function removePlanMemberInDatabase(input: {
  planId: string;
  actorId: string;
  memberId: string;
}): Promise<MemberRemovalResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const planResult = await client.query<{ owner_id: string }>(
      "SELECT owner_id FROM plans WHERE id = $1 FOR UPDATE", [input.planId],
    );
    const plan = planResult.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    if (input.memberId === plan.owner_id) {
      await client.query("ROLLBACK");
      return { status: 409, error: "The organizer cannot leave or be removed from their plan." };
    }
    if (input.actorId !== plan.owner_id && input.actorId !== input.memberId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the organizer can remove another member." };
    }
    const membership = await client.query(
      "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2 FOR UPDATE",
      [input.planId, input.memberId],
    );
    if (!membership.rowCount) {
      await client.query("ROLLBACK");
      return { status: 404, error: "This member is no longer in the plan." };
    }
    await preserveMemberCreatedContent(
      client, input.planId, input.memberId, plan.owner_id,
    );
    await client.query(
      `INSERT INTO invitation_responses (plan_id, user_id, response, responded_at)
       VALUES ($1, $2, 'declined', now())
       ON CONFLICT (plan_id, user_id) DO UPDATE
         SET response = 'declined', responded_at = now()`,
      [input.planId, input.memberId],
    );
    await client.query(
      "DELETE FROM plan_members WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.memberId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const updated = await findPlanInDatabase(input.planId);
  return updated
    ? { plan: updated }
    : { status: 404, error: "Plan not found." };
}

type WorkflowResult =
  | { plan: Plan }
  | { status: 400 | 403 | 404 | 409; error: string };

/** Stores one member's full set of date and time replies atomically. */
export async function saveAvailabilityInDatabase(input: {
  planId: string;
  userId: string;
  dates: string[];
  times: string[];
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const planResult = await client.query<{
      date_mode: "poll" | "fixed";
      finalized_at: Date | null;
      voting_deadline: Date | string | null;
    }>(
      "SELECT date_mode, finalized_at, voting_deadline FROM plans WHERE id = $1 FOR UPDATE",
      [input.planId],
    );
    const plan = planResult.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    const member = await client.query(
      "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.userId],
    );
    if (member.rowCount === 0) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Join the plan before sharing your availability." };
    }
    if (plan.finalized_at) {
      await client.query("ROLLBACK");
      return { status: 409, error: "This plan is finalized. Date replies are closed." };
    }
    if (plan.date_mode !== "poll") {
      await client.query("ROLLBACK");
      return { status: 400, error: "This plan uses a fixed date." };
    }
    if (plan.voting_deadline && dateText(plan.voting_deadline)! < input.today) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Voting has closed. Ask the organizer if the poll can be reopened." };
    }

    for (const date of input.dates) {
      await client.query(
        "INSERT INTO plan_dates (plan_id, local_date) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        [input.planId, date],
      );
    }
    await client.query(
      "DELETE FROM date_availability WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.userId],
    );
    for (const date of input.dates) {
      await client.query(
        "INSERT INTO date_availability (plan_id, local_date, user_id) VALUES ($1, $2, $3)",
        [input.planId, date, input.userId],
      );
    }
    await client.query(
      "DELETE FROM time_availability WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.userId],
    );
    for (const time of input.times) {
      await client.query(
        "INSERT INTO time_availability (plan_id, local_time, user_id) VALUES ($1, $2, $3)",
        [input.planId, time, input.userId],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const updatedPlan = await findPlanInDatabase(input.planId);
  return updatedPlan
    ? { plan: updatedPlan }
    : { status: 404, error: "Plan not found." };
}

/** Adds a group's time choice, preventing duplicate suggestions in concurrent requests. */
export async function addTimeSuggestionInDatabase(input: {
  planId: string;
  userId: string;
  time: string;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const planResult = await client.query<{
      date_mode: "poll" | "fixed";
      finalized_at: Date | null;
      voting_deadline: Date | string | null;
    }>(
      "SELECT date_mode, finalized_at, voting_deadline FROM plans WHERE id = $1 FOR UPDATE",
      [input.planId],
    );
    const plan = planResult.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    const member = await client.query(
      "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.userId],
    );
    if (member.rowCount === 0) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Join the plan to suggest a time." };
    }
    if (plan.finalized_at) {
      await client.query("ROLLBACK");
      return { status: 409, error: "This plan is finalized." };
    }
    if (plan.date_mode !== "poll") {
      await client.query("ROLLBACK");
      return { status: 400, error: "This plan uses a fixed date." };
    }
    if (plan.voting_deadline && dateText(plan.voting_deadline)! < input.today) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Time voting has closed." };
    }
    const inserted = await client.query(
      `INSERT INTO time_suggestions (plan_id, local_time, suggested_by)
       VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
      [input.planId, input.time, input.userId],
    );
    if (inserted.rowCount === 0) {
      await client.query("ROLLBACK");
      return { status: 409, error: "That time has already been suggested." };
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const updatedPlan = await findPlanInDatabase(input.planId);
  return updatedPlan
    ? { plan: updatedPlan }
    : { status: 404, error: "Plan not found." };
}

/** Changes a time suggestion and clears votes attached to the old time. */
export async function editTimeSuggestionInDatabase(input: {
  planId: string;
  userId: string;
  oldTime: string;
  newTime: string;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const planResult = await client.query<{
      owner_id: string; date_mode: "poll" | "fixed"; finalized_at: Date | null;
      voting_deadline: Date | string | null;
    }>("SELECT owner_id, date_mode, finalized_at, voting_deadline FROM plans WHERE id = $1 FOR UPDATE", [input.planId]);
    const plan = planResult.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    const member = await client.query(
      "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.userId],
    );
    if (!member.rowCount) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Join the plan before editing a time suggestion." };
    }
    if (plan.finalized_at || plan.date_mode !== "poll") {
      await client.query("ROLLBACK");
      return { status: 409, error: "Time suggestions can only be changed while the date poll is open." };
    }
    if (plan.voting_deadline && dateText(plan.voting_deadline)! < input.today) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Time voting has closed." };
    }
    const suggestion = await client.query<{ suggested_by: string }>(
      "SELECT suggested_by FROM time_suggestions WHERE plan_id = $1 AND local_time = $2 FOR UPDATE",
      [input.planId, input.oldTime],
    );
    if (!suggestion.rowCount) {
      await client.query("ROLLBACK");
      return { status: 404, error: "That time suggestion no longer exists." };
    }
    if (suggestion.rows[0]!.suggested_by !== input.userId && plan.owner_id !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the person who suggested this time or the organizer can edit it." };
    }
    if (input.oldTime !== input.newTime) {
      const duplicate = await client.query(
        "SELECT 1 FROM time_suggestions WHERE plan_id = $1 AND local_time = $2",
        [input.planId, input.newTime],
      );
      if (duplicate.rowCount) {
        await client.query("ROLLBACK");
        return { status: 409, error: "That time has already been suggested." };
      }
      await client.query(
        "DELETE FROM time_availability WHERE plan_id = $1 AND local_time = $2",
        [input.planId, input.oldTime],
      );
      await client.query(
        "UPDATE time_suggestions SET local_time = $3 WHERE plan_id = $1 AND local_time = $2",
        [input.planId, input.oldTime, input.newTime],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const updatedPlan = await findPlanInDatabase(input.planId);
  return updatedPlan ? { plan: updatedPlan } : { status: 404, error: "Plan not found." };
}

/** Removes a time suggestion and its associated availability replies. */
export async function deleteTimeSuggestionInDatabase(input: {
  planId: string;
  userId: string;
  time: string;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const planResult = await client.query<{
      owner_id: string; date_mode: "poll" | "fixed"; finalized_at: Date | null;
      voting_deadline: Date | string | null;
    }>("SELECT owner_id, date_mode, finalized_at, voting_deadline FROM plans WHERE id = $1 FOR UPDATE", [input.planId]);
    const plan = planResult.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    const member = await client.query(
      "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.userId],
    );
    if (!member.rowCount) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Join the plan before deleting a time suggestion." };
    }
    if (plan.finalized_at || plan.date_mode !== "poll") {
      await client.query("ROLLBACK");
      return { status: 409, error: "Time suggestions can only be changed while the date poll is open." };
    }
    if (plan.voting_deadline && dateText(plan.voting_deadline)! < input.today) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Time voting has closed." };
    }
    const suggestion = await client.query<{ suggested_by: string }>(
      "SELECT suggested_by FROM time_suggestions WHERE plan_id = $1 AND local_time = $2 FOR UPDATE",
      [input.planId, input.time],
    );
    if (!suggestion.rowCount) {
      await client.query("ROLLBACK");
      return { status: 404, error: "That time suggestion no longer exists." };
    }
    if (suggestion.rows[0]!.suggested_by !== input.userId && plan.owner_id !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the person who suggested this time or the organizer can delete it." };
    }
    await client.query(
      "DELETE FROM time_suggestions WHERE plan_id = $1 AND local_time = $2",
      [input.planId, input.time],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const updatedPlan = await findPlanInDatabase(input.planId);
  return updatedPlan ? { plan: updatedPlan } : { status: 404, error: "Plan not found." };
}

type OptionFields = {
  title: string;
  description: string;
  location: string;
  estimatedCostPerPerson?: number;
};

type PollMutationCheck =
  | { ok: true; ownerId: string }
  | { ok: false; status: 403 | 404 | 409; error: string };

/** Shared plan/member/poll checks for mutations made before a plan is finalized. */
async function checkPollMutation(
  client: import("pg").PoolClient,
  planId: string,
  userId: string,
  today: string,
): Promise<PollMutationCheck> {
  const result = await client.query<{
    owner_id: string;
    finalized_at: Date | null;
    voting_deadline: Date | string | null;
  }>(
    "SELECT owner_id, finalized_at, voting_deadline FROM plans WHERE id = $1 FOR UPDATE",
    [planId],
  );
  const plan = result.rows[0];
  if (!plan) return { ok: false, status: 404, error: "Plan not found." };
  const member = await client.query(
    "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
    [planId, userId],
  );
  if (member.rowCount === 0)
    return { ok: false, status: 403, error: "Join the plan before changing options or votes." };
  if (plan.finalized_at)
    return { ok: false, status: 409, error: "This plan is finalized." };
  if (plan.voting_deadline && dateText(plan.voting_deadline)! < today)
    return { ok: false, status: 409, error: "Voting has closed. Ask the organizer to reopen the poll." };
  return { ok: true, ownerId: plan.owner_id };
}

async function finishPlanMutation(planId: string): Promise<WorkflowResult> {
  const plan = await findPlanInDatabase(planId);
  return plan ? { plan } : { status: 404, error: "Plan not found." };
}

export async function addOptionInDatabase(input: {
  planId: string;
  userId: string;
  option: OptionFields;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const check = await checkPollMutation(client, input.planId, input.userId, input.today);
    if (!check.ok) {
      await client.query("ROLLBACK");
      return { status: check.status, error: check.error };
    }
    await client.query(
      `INSERT INTO plan_options (plan_id, title, description, location, estimated_cost_per_person, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [input.planId, input.option.title, input.option.description, input.option.location,
        input.option.estimatedCostPerPerson ?? null, input.userId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function voteForOptionInDatabase(input: {
  planId: string;
  optionId: string;
  userId: string;
  remove: boolean;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const check = await checkPollMutation(client, input.planId, input.userId, input.today);
    if (!check.ok) {
      await client.query("ROLLBACK");
      return { status: check.status, error: check.error };
    }
    const option = await client.query(
      "SELECT 1 FROM plan_options WHERE plan_id = $1 AND id = $2",
      [input.planId, input.optionId],
    );
    if (option.rowCount === 0) {
      await client.query("ROLLBACK");
      return { status: 404, error: "That option is no longer available." };
    }
    if (input.remove) {
      const deleted = await client.query(
        "DELETE FROM option_votes WHERE plan_id = $1 AND user_id = $2 AND option_id = $3",
        [input.planId, input.userId, input.optionId],
      );
      if ((deleted.rowCount ?? 0) > 0) {
        await client.query("COMMIT");
      } else {
        await client.query(
          `INSERT INTO option_votes (plan_id, option_id, user_id) VALUES ($1, $2, $3)
           ON CONFLICT (plan_id, user_id) DO UPDATE SET option_id = EXCLUDED.option_id, created_at = now()`,
          [input.planId, input.optionId, input.userId],
        );
        await client.query("COMMIT");
      }
    } else {
      await client.query(
        `INSERT INTO option_votes (plan_id, option_id, user_id) VALUES ($1, $2, $3)
         ON CONFLICT (plan_id, user_id) DO UPDATE SET option_id = EXCLUDED.option_id, created_at = now()`,
        [input.planId, input.optionId, input.userId],
      );
      await client.query("COMMIT");
    }
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function editOptionInDatabase(input: {
  planId: string;
  optionId: string;
  userId: string;
  option: OptionFields;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const check = await checkPollMutation(client, input.planId, input.userId, input.today);
    if (!check.ok) {
      await client.query("ROLLBACK");
      return { status: check.status, error: check.error };
    }
    const option = await client.query<{ created_by: string }>(
      "SELECT created_by FROM plan_options WHERE plan_id = $1 AND id = $2 FOR UPDATE",
      [input.planId, input.optionId],
    );
    const existing = option.rows[0];
    if (!existing) {
      await client.query("ROLLBACK");
      return { status: 404, error: "That option is no longer available." };
    }
    if (existing.created_by !== input.userId && check.ownerId !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the option creator or organizer can edit it." };
    }
    await client.query(
      `UPDATE plan_options SET title = $3, description = $4, location = $5,
              estimated_cost_per_person = $6 WHERE plan_id = $1 AND id = $2`,
      [input.planId, input.optionId, input.option.title, input.option.description,
        input.option.location, input.option.estimatedCostPerPerson ?? null],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function deleteOptionInDatabase(input: {
  planId: string;
  optionId: string;
  userId: string;
  today: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const check = await checkPollMutation(client, input.planId, input.userId, input.today);
    if (!check.ok) {
      await client.query("ROLLBACK");
      return { status: check.status, error: check.error };
    }
    const option = await client.query<{ created_by: string }>(
      "SELECT created_by FROM plan_options WHERE plan_id = $1 AND id = $2 FOR UPDATE",
      [input.planId, input.optionId],
    );
    const existing = option.rows[0];
    if (!existing) {
      await client.query("ROLLBACK");
      return { status: 404, error: "That option is no longer available." };
    }
    if (existing.created_by !== input.userId && check.ownerId !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the option creator or organizer can remove it." };
    }
    await client.query("DELETE FROM plan_options WHERE plan_id = $1 AND id = $2", [input.planId, input.optionId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

type NeedFields = {
  id: string;
  title: string;
  details: string;
  responsibleId?: string;
  status: NeedItem["status"];
  createdById: string;
  createdAt: string;
};

type NeedMutationInput = { planId: string; needId: string; userId: string };

async function checkNeedAccess(
  client: import("pg").PoolClient,
  planId: string,
  userId: string,
) {
  const planResult = await client.query<{ owner_id: string; finalized_at: Date | null }>(
    "SELECT owner_id, finalized_at FROM plans WHERE id = $1 FOR UPDATE",
    [planId],
  );
  const plan = planResult.rows[0];
  if (!plan) return { ok: false as const, status: 404 as const, error: "Plan not found." };
  const member = await client.query(
    "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
    [planId, userId],
  );
  if (!member.rowCount)
    return { ok: false as const, status: 403 as const, error: "Join this plan before editing its checklist." };
  return { ok: true as const, ownerId: plan.owner_id, finalized: Boolean(plan.finalized_at) };
}

async function checkNeedOwnership(
  client: import("pg").PoolClient,
  input: NeedMutationInput,
  ownerId: string,
) {
  const result = await client.query<{ created_by: string }>(
    "SELECT created_by FROM plan_needs WHERE plan_id = $1 AND id = $2 FOR UPDATE",
    [input.planId, input.needId],
  );
  const item = result.rows[0];
  if (!item) return { ok: false as const, status: 404 as const, error: "This checklist item no longer exists." };
  if (item.created_by !== input.userId && ownerId !== input.userId)
    return { ok: false as const, status: 403 as const, error: "Only its creator or the organizer can edit this item." };
  return { ok: true as const };
}

export async function addNeedInDatabase(input: {
  planId: string;
  userId: string;
  need: NeedFields;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    if (!access.finalized) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Finalize the plan before adding checklist items." };
    }
    if (input.need.responsibleId) {
      const responsible = await client.query(
        "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
        [input.planId, input.need.responsibleId],
      );
      if (!responsible.rowCount) delete input.need.responsibleId;
    }
    await client.query(
      `INSERT INTO plan_needs (id, plan_id, title, details, responsible_id, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [input.need.id, input.planId, input.need.title, input.need.details,
        input.need.responsibleId ?? null, input.need.status, input.userId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function editNeedInDatabase(input: NeedMutationInput & {
  title: string;
  details: string;
  responsibleId?: string | null;
  status?: NeedItem["status"];
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    const ownership = await checkNeedOwnership(client, input, access.ownerId);
    if (!ownership.ok) {
      await client.query("ROLLBACK");
      return { status: ownership.status, error: ownership.error };
    }
    if (input.responsibleId) {
      const responsible = await client.query(
        "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
        [input.planId, input.responsibleId],
      );
      if (!responsible.rowCount) delete input.responsibleId;
    }
    await client.query(
      `UPDATE plan_needs SET title = $3, details = $4,
        responsible_id = CASE WHEN $5::boolean THEN $6::uuid ELSE responsible_id END,
        status = COALESCE($7, status), updated_at = now()
       WHERE plan_id = $1 AND id = $2`,
      [input.planId, input.needId, input.title, input.details,
        input.responsibleId !== undefined, input.responsibleId ?? null, input.status ?? null],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function deleteNeedInDatabase(
  input: NeedMutationInput,
): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    const ownership = await checkNeedOwnership(client, input, access.ownerId);
    if (!ownership.ok) {
      await client.query("ROLLBACK");
      return { status: ownership.status, error: ownership.error };
    }
    await client.query("DELETE FROM plan_needs WHERE plan_id = $1 AND id = $2", [input.planId, input.needId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

type CostMutationInput = { planId: string; costId: string; userId: string };

async function checkCostOwnership(
  client: import("pg").PoolClient,
  input: CostMutationInput,
  ownerId: string,
) {
  const result = await client.query<{ created_by: string }>(
    "SELECT created_by FROM plan_costs WHERE plan_id = $1 AND id = $2 FOR UPDATE",
    [input.planId, input.costId],
  );
  const cost = result.rows[0];
  if (!cost) return { ok: false as const, status: 404 as const, error: "This cost no longer exists." };
  if (cost.created_by !== input.userId && ownerId !== input.userId)
    return { ok: false as const, status: 403 as const, error: "Only its creator or the organizer can change this cost." };
  return { ok: true as const };
}

export async function addCostInDatabase(input: {
  planId: string;
  userId: string;
  cost: CostItem;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    if (!access.finalized) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Finalize the plan before adding shared costs." };
    }
    await client.query(
      `INSERT INTO plan_costs (id, plan_id, title, amount, responsible_id, created_by, paid_by_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [input.cost.id, input.planId, input.cost.title, input.cost.amount,
        input.cost.responsibleId ?? null, input.userId, input.cost.paidById ?? input.userId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function editCostInDatabase(input: CostMutationInput & {
  title: string;
  amount: number;
  responsibleId: string | null;
  paidById: string | null;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    const ownership = await checkCostOwnership(client, input, access.ownerId);
    if (!ownership.ok) {
      await client.query("ROLLBACK");
      return { status: ownership.status, error: ownership.error };
    }
    await client.query(
      `UPDATE plan_costs
          SET title = $3, amount = $4, responsible_id = $5,
              paid_by_id = $6, updated_at = now()
        WHERE plan_id = $1 AND id = $2`,
      [input.planId, input.costId, input.title, input.amount, input.responsibleId,
        input.paidById ?? input.userId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function deleteCostInDatabase(
  input: CostMutationInput,
): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    const ownership = await checkCostOwnership(client, input, access.ownerId);
    if (!ownership.ok) {
      await client.query("ROLLBACK");
      return { status: ownership.status, error: ownership.error };
    }
    await client.query("DELETE FROM plan_costs WHERE plan_id = $1 AND id = $2", [input.planId, input.costId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function saveContributionInDatabase(input: {
  planId: string;
  userId: string;
  memberId: string;
  amount: number;
  status: Contribution["status"];
  proof?: { name: string; contentType: string; bytes: Buffer };
  removeProof: boolean;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.userId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    if (!access.finalized) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Finalize the plan before tracking contributions." };
    }
    const target = await client.query(
      "SELECT 1 FROM plan_members WHERE plan_id = $1 AND user_id = $2",
      [input.planId, input.memberId],
    );
    if (!target.rowCount) {
      await client.query("ROLLBACK");
      return { status: 400, error: "Choose a person in this group." };
    }
    if (input.memberId !== input.userId && input.userId !== access.ownerId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the organizer can add someone else." };
    }
    await client.query(
      `INSERT INTO member_contributions (plan_id, user_id, amount, status)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (plan_id, user_id) DO UPDATE
         SET amount = EXCLUDED.amount, status = EXCLUDED.status, updated_at = now()`,
      [input.planId, input.memberId, input.amount, input.status],
    );
    if (input.removeProof) {
      await client.query(
        "DELETE FROM proof_assets WHERE plan_id = $1 AND user_id = $2",
        [input.planId, input.memberId],
      );
    } else if (input.proof) {
      await client.query(
        `INSERT INTO proof_assets
           (plan_id, user_id, object_key, original_name, content_type, byte_size, image_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (plan_id, user_id) DO UPDATE SET
           object_key = EXCLUDED.object_key,
           original_name = EXCLUDED.original_name,
           content_type = EXCLUDED.content_type,
           byte_size = EXCLUDED.byte_size,
           image_data = EXCLUDED.image_data,
           created_at = now()`,
        [input.planId, input.memberId, `database://${randomUUID()}`, input.proof.name,
          input.proof.contentType, input.proof.bytes.byteLength, input.proof.bytes],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function savePlanPaymentInDatabase(input: {
  planId: string;
  actorId: string;
  paymentId?: string;
  payerId: string;
  recipientId: string | null;
  amount: number;
  status: SettlementPayment["status"];
  proof?: { name: string; contentType: string; bytes: Buffer };
  removeProof: boolean;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const access = await checkNeedAccess(client, input.planId, input.actorId);
    if (!access.ok) {
      await client.query("ROLLBACK");
      return { status: access.status, error: access.error };
    }
    if (!access.finalized) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Finalize the plan before recording reimbursements." };
    }
    if (input.actorId !== input.payerId && input.actorId !== access.ownerId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the payer or organizer can update this payment." };
    }
    const memberIds = input.recipientId ? [input.payerId, input.recipientId] : [input.payerId];
    const members = await client.query(
      "SELECT user_id FROM plan_members WHERE plan_id = $1 AND user_id = ANY($2::uuid[])",
      [input.planId, memberIds],
    );
    if (members.rowCount !== memberIds.length || input.payerId === input.recipientId) {
      await client.query("ROLLBACK");
      return { status: 400, error: "Choose two different current plan members." };
    }
    const paymentId = input.paymentId ?? randomUUID();
    const saved = await client.query<{ id: string }>(
      `INSERT INTO plan_payments (id, plan_id, payer_id, recipient_id, amount, status)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE
         SET payer_id = EXCLUDED.payer_id, recipient_id = EXCLUDED.recipient_id,
             amount = EXCLUDED.amount, status = EXCLUDED.status,
             verified_at = NULL, verified_by = NULL, updated_at = now()
       WHERE plan_payments.plan_id = EXCLUDED.plan_id
       RETURNING id`,
      [paymentId, input.planId, input.payerId, input.recipientId, input.amount, input.status],
    );
    if (!saved.rowCount) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Payment record not found." };
    }
    const savedPaymentId = saved.rows[0]!.id;
    if (input.removeProof) {
      await client.query("DELETE FROM plan_payment_proofs WHERE payment_id = $1", [savedPaymentId]);
    } else if (input.proof) {
      await client.query(
        `INSERT INTO plan_payment_proofs (payment_id, original_name, content_type, byte_size, image_data)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (payment_id) DO UPDATE SET
           original_name = EXCLUDED.original_name,
           content_type = EXCLUDED.content_type,
           byte_size = EXCLUDED.byte_size,
           image_data = EXCLUDED.image_data,
           created_at = now()`,
        [savedPaymentId, input.proof.name, input.proof.contentType,
          input.proof.bytes.byteLength, input.proof.bytes],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function verifyPlanPaymentInDatabase(input: {
  planId: string;
  paymentId: string;
  actorId: string;
  verified: boolean;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      owner_id: string;
      status: SettlementPayment["status"];
      has_proof: boolean;
    }>(
      `SELECT plan.owner_id, payment.status,
              EXISTS (SELECT 1 FROM plan_payment_proofs proof WHERE proof.payment_id = payment.id) AS has_proof
         FROM plans plan
         JOIN plan_payments payment ON payment.plan_id = plan.id
        WHERE plan.id = $1 AND payment.id = $2 FOR UPDATE OF payment`,
      [input.planId, input.paymentId],
    );
    const payment = result.rows[0];
    if (!payment) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Payment record not found." };
    }
    if (payment.owner_id !== input.actorId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the planner can verify a payment." };
    }
    if (input.verified && payment.status !== "marked_paid") {
      await client.query("ROLLBACK");
      return { status: 409, error: "The payer must mark this payment paid first." };
    }
    if (input.verified && !payment.has_proof) {
      await client.query("ROLLBACK");
      return { status: 409, error: "Add a proof photo before verifying this payment." };
    }
    await client.query(
      `UPDATE plan_payments SET verified_at = $3, verified_by = $4, updated_at = now()
        WHERE plan_id = $1 AND id = $2`,
      [input.planId, input.paymentId, input.verified ? new Date() : null,
        input.verified ? input.actorId : null],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function findPlanPaymentProofInDatabase(paymentId: string) {
  if (!database) return undefined;
  const result = await database.query<{
    original_name: string;
    content_type: string;
    image_data: Buffer;
  }>(
    "SELECT original_name, content_type, image_data FROM plan_payment_proofs WHERE payment_id = $1",
    [paymentId],
  );
  const proof = result.rows[0];
  if (!proof) return undefined;
  return {
    name: proof.original_name,
    dataUrl: `data:${proof.content_type};base64,${proof.image_data.toString("base64")}`,
  };
}

export async function findProofInDatabase(planId: string, userId: string) {
  if (!database) return undefined;
  const result = await database.query<{
    original_name: string;
    content_type: string;
    image_data: Buffer | null;
  }>(
    `SELECT original_name, content_type, image_data FROM proof_assets
      WHERE plan_id = $1 AND user_id = $2`,
    [planId, userId],
  );
  const proof = result.rows[0];
  if (!proof?.image_data) return undefined;
  const bytes = Buffer.from(proof.image_data);
  return {
    dataUrl: `data:${proof.content_type};base64,${bytes.toString("base64")}`,
    name: proof.original_name,
  };
}

export async function finalizePlanInDatabase(input: {
  planId: string;
  userId: string;
  date: string;
  optionId: string;
  eventTime?: string;
  eventLocation?: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      owner_id: string;
      finalized_at: Date | null;
      date_mode: "poll" | "fixed";
      fixed_date: Date | string | null;
    }>(
      "SELECT owner_id, finalized_at, date_mode, fixed_date FROM plans WHERE id = $1 FOR UPDATE",
      [input.planId],
    );
    const plan = result.rows[0];
    if (!plan) {
      await client.query("ROLLBACK");
      return { status: 404, error: "Plan not found." };
    }
    if (plan.owner_id !== input.userId) {
      await client.query("ROLLBACK");
      return { status: 403, error: "Only the organizer can finalize this plan." };
    }
    if (plan.finalized_at) {
      await client.query("ROLLBACK");
      return { status: 409, error: "This plan has already been finalized." };
    }
    const dateValid = plan.date_mode === "fixed"
      ? dateText(plan.fixed_date) === input.date
      : (await client.query(
          "SELECT 1 FROM date_availability WHERE plan_id = $1 AND local_date = $2 LIMIT 1",
          [input.planId, input.date],
        )).rowCount !== 0;
    if (!dateValid) {
      await client.query("ROLLBACK");
      return { status: 400, error: "Choose a date that received a vote." };
    }
    const option = await client.query(
      `SELECT 1 FROM plan_options o JOIN option_votes v
         ON v.plan_id = o.plan_id AND v.option_id = o.id
        WHERE o.plan_id = $1 AND o.id = $2 LIMIT 1`,
      [input.planId, input.optionId],
    );
    if (!option.rowCount) {
      await client.query("ROLLBACK");
      return { status: 400, error: "Choose a plan idea that received a vote." };
    }
    if (plan.date_mode === "poll") {
      if (!input.eventTime) {
        await client.query("ROLLBACK");
        return { status: 400, error: "Choose a suggested time." };
      }
      const time = await client.query(
        `SELECT 1 FROM time_availability WHERE plan_id = $1 AND local_time = $2 LIMIT 1`,
        [input.planId, input.eventTime],
      );
      if (!time.rowCount) {
        await client.query("ROLLBACK");
        return { status: 400, error: "Choose a time that received a vote." };
      }
      const suggestion = await client.query(
        "SELECT 1 FROM time_suggestions WHERE plan_id = $1 AND local_time = $2",
        [input.planId, input.eventTime],
      );
      if (!suggestion.rowCount) {
        await client.query("ROLLBACK");
        return { status: 400, error: "Choose a suggested time." };
      }
    }
    await client.query(
      `UPDATE plans SET finalized_at = now(), final_date = $2, final_option_id = $3,
         event_time = $4, event_location = $5, updated_at = now()
       WHERE id = $1`,
      [input.planId, input.date, input.optionId, input.eventTime ?? null,
        input.eventLocation || null],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  return finishPlanMutation(input.planId);
}

export async function editFinalEventInDatabase(input: {
  planId: string;
  userId: string;
  eventTime?: string;
  eventLocation?: string;
}): Promise<WorkflowResult> {
  if (!database) throw new Error("Postgres is not configured.");
  const result = await database.query<{ owner_id: string; finalized_at: Date | null }>(
    "SELECT owner_id, finalized_at FROM plans WHERE id = $1",
    [input.planId],
  );
  const plan = result.rows[0];
  if (!plan) return { status: 404, error: "Plan not found." };
  if (plan.owner_id !== input.userId)
    return { status: 403, error: "Only the organizer can edit event details." };
  if (!plan.finalized_at)
    return { status: 409, error: "Finalize the plan before editing event details." };
  await database.query(
    `UPDATE plans SET event_time = $2, event_location = $3, updated_at = now()
      WHERE id = $1`,
    [input.planId, input.eventTime ?? null, input.eventLocation || null],
  );
  return finishPlanMutation(input.planId);
}

export async function deletePlanInDatabase(input: {
  planId: string;
  userId: string;
}): Promise<{ deleted: true } | { status: 403 | 404; error: string }> {
  if (!database) throw new Error("Postgres is not configured.");
  const result = await database.query<{ owner_id: string }>(
    "SELECT owner_id FROM plans WHERE id = $1",
    [input.planId],
  );
  const plan = result.rows[0];
  if (!plan) return { status: 404, error: "This event has already been deleted." };
  if (plan.owner_id !== input.userId)
    return { status: 403, error: "Only the event owner can delete this event." };
  await database.query("DELETE FROM plans WHERE id = $1", [input.planId]);
  return { deleted: true };
}
