/** Deduplicates plan and group-expense creates for safe client retries. */
import { createHash, randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { database } from "./database.js";

type CachedResponse = {
  requestHash: string;
  statusCode: number;
  body: string;
  contentType: string;
  expiresAt: number;
};
type ActiveRequest = {
  userId: string;
  key: string;
  requestHash: string;
  requestId?: string;
  release?: () => void;
};

const responseByRequest = new WeakMap<FastifyRequest, ActiveRequest>();
const memoryResponses = new Map<string, CachedResponse>();
const memoryLocks = new Map<string, Promise<void>>();
const retentionMs = 24 * 60 * 60 * 1000;

function isCreateRequest(request: FastifyRequest) {
  if (request.method !== "POST") return false;
  const path = new URL(request.url, "http://localhost").pathname;
  return path === "/plans" || /^\/groups\/[^/]+\/expenses$/.test(path);
}

function requestHash(request: FastifyRequest) {
  return createHash("sha256")
    .update(JSON.stringify({ method: request.method, url: request.url, body: request.body }))
    .digest("hex");
}

function asString(payload: string | Buffer | NodeJS.ReadableStream) {
  if (typeof payload === "string") return payload;
  if (Buffer.isBuffer(payload)) return payload.toString("utf8");
  return "";
}

function lockMemoryKey(identity: string) {
  const previous = memoryLocks.get(identity) ?? Promise.resolve();
  let unlock!: () => void;
  const current = new Promise<void>((resolve) => { unlock = resolve; });
  const tail = previous.then(() => current);
  memoryLocks.set(identity, tail);
  return previous.then(() => () => {
    unlock();
    if (memoryLocks.get(identity) === tail) memoryLocks.delete(identity);
  });
}

function memoryIdentity(userId: string, key: string) {
  return `${userId}:${key}`;
}

/** Returns true when the request was answered from cache or rejected. */
export async function beginIdempotentRequest(
  request: FastifyRequest,
  reply: FastifyReply,
  userId: unknown,
): Promise<boolean> {
  if (!isCreateRequest(request)) return false;
  const key = request.headers["idempotency-key"];
  if (typeof key !== "string" || !/^[A-Za-z0-9._:-]{8,128}$/.test(key)) {
    reply.code(400).send({ error: "Send a valid Idempotency-Key to create this record safely." });
    return true;
  }
  if (typeof userId !== "string" || userId.length === 0) return false;

  const hash = requestHash(request);
  if (database) {
    const client = await database.connect();
    const lockName = `taraplano:idempotency:${userId}:${key}`;
    try {
      await client.query("SELECT pg_advisory_lock(hashtextextended($1, 0))", [lockName]);
      const cached = await client.query<{
        request_id: string;
        request_hash: string;
        response_status: number | null;
        response_body: string | null;
        response_content_type: string | null;
        created_at: Date | string;
      }>(
        `SELECT request_id, request_hash, response_status, response_body,
                response_content_type, created_at
           FROM idempotency_records
          WHERE user_id = $1 AND idempotency_key = $2 AND expires_at > now()`,
        [userId, key],
      );
      if (cached.rows[0]) {
        const saved = cached.rows[0];
        if (saved.request_hash.trim() !== hash) {
          await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockName]);
          client.release();
          reply.code(409).send({ error: "This Idempotency-Key was already used for a different request." });
          return true;
        }
        if (saved.response_status !== null && saved.response_body !== null) {
          await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockName]);
          client.release();
          reply.code(saved.response_status)
            .header("Content-Type", saved.response_content_type ?? "application/json; charset=utf-8")
            .send(saved.response_body);
          return true;
        }
        const createdAt = new Date(saved.created_at).getTime();
        if (Date.now() - createdAt < 5 * 60_000) {
          await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockName]);
          client.release();
          return await waitForDatabaseResponse(userId, key, hash, reply);
        }
        await client.query(
          "DELETE FROM idempotency_records WHERE user_id = $1 AND idempotency_key = $2",
          [userId, key],
        );
      }
      await client.query(
        "DELETE FROM idempotency_records WHERE user_id = $1 AND idempotency_key = $2 AND expires_at <= now()",
        [userId, key],
      );
      const requestId = randomUUID();
      await client.query(
        `INSERT INTO idempotency_records (user_id, idempotency_key, request_id, request_hash)
         VALUES ($1, $2, $3, $4)`,
        [userId, key, requestId, hash],
      );
      responseByRequest.set(request, { userId, key, requestHash: hash, requestId });
      await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockName]);
      client.release();
      return false;
    } catch (error) {
      try { await client.query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [lockName]); }
      catch { /* The connection may already be unusable. */ }
      client.release();
      throw error;
    }
  }

  const identity = memoryIdentity(userId, key);
  const release = await lockMemoryKey(identity);
  const cached = memoryResponses.get(identity);
  if (cached && cached.expiresAt <= Date.now()) memoryResponses.delete(identity);
  else if (cached) {
    release();
    if (cached.requestHash !== hash) {
      reply.code(409).send({ error: "This Idempotency-Key was already used for a different request." });
    } else {
      reply.code(cached.statusCode).header("Content-Type", cached.contentType).send(cached.body);
    }
    return true;
  }
  responseByRequest.set(request, { userId, key, requestHash: hash, release });
  return false;
}

async function waitForDatabaseResponse(
  userId: string,
  key: string,
  hash: string,
  reply: FastifyReply,
): Promise<boolean> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const result = await database!.query<{
      request_hash: string;
      response_status: number | null;
      response_body: string | null;
      response_content_type: string | null;
    }>(
      `SELECT request_hash, response_status, response_body, response_content_type
         FROM idempotency_records
        WHERE user_id = $1 AND idempotency_key = $2 AND expires_at > now()`,
      [userId, key],
    );
    const saved = result.rows[0];
    if (!saved) {
      reply.header("Retry-After", "2").code(409)
        .send({ error: "The saved retry record expired. Retry the same request with the same Idempotency-Key." });
      return true;
    }
    if (saved.request_hash.trim() !== hash) {
      reply.code(409).send({ error: "This Idempotency-Key was already used for a different request." });
      return true;
    }
    if (saved.response_status !== null && saved.response_body !== null) {
      reply.code(saved.response_status)
        .header("Content-Type", saved.response_content_type ?? "application/json; charset=utf-8")
        .send(saved.response_body);
      return true;
    }
  }
  reply.header("Retry-After", "2").code(409)
    .send({ error: "This request is still being processed. Retry with the same Idempotency-Key." });
  return true;
}

async function finish(request: FastifyRequest, reply: FastifyReply, payload?: string | Buffer | NodeJS.ReadableStream) {
  const active = responseByRequest.get(request);
  if (!active) return;
  responseByRequest.delete(request);
  const body = payload === undefined ? "" : asString(payload);
  const contentType = String(reply.getHeader("content-type") ?? "application/json; charset=utf-8");
  try {
    if (database && active.requestId) {
      await database.query(
        `UPDATE idempotency_records
            SET response_status = $4, response_body = $5, response_content_type = $6,
                expires_at = now() + interval '24 hours'
          WHERE user_id = $1 AND idempotency_key = $2 AND request_id = $3`,
        [active.userId, active.key, active.requestId, reply.statusCode, body, contentType],
      );
      await database.query("DELETE FROM idempotency_records WHERE expires_at <= now()");
    } else {
      memoryResponses.set(memoryIdentity(active.userId, active.key), {
        requestHash: active.requestHash,
        statusCode: reply.statusCode,
        body,
        contentType,
        expiresAt: Date.now() + retentionMs,
      });
    }
  } finally {
    if (database && active.requestId)
      await database.query(
        `DELETE FROM idempotency_records
          WHERE user_id = $1 AND idempotency_key = $2 AND request_id = $3 AND response_status IS NULL`,
        [active.userId, active.key, active.requestId],
      );
    active.release?.();
  }
}

export async function saveIdempotentResponse(
  request: FastifyRequest,
  reply: FastifyReply,
  payload: string | Buffer | NodeJS.ReadableStream,
) {
  await finish(request, reply, payload);
  return payload;
}

export async function releaseIdempotentRequest(request: FastifyRequest) {
  const active = responseByRequest.get(request);
  if (!active) return;
  responseByRequest.delete(request);
  try {
    if (database && active.requestId)
      await database.query(
        `DELETE FROM idempotency_records
          WHERE user_id = $1 AND idempotency_key = $2 AND request_id = $3 AND response_status IS NULL`,
        [active.userId, active.key, active.requestId],
      );
  } finally {
    active.release?.();
  }
}
