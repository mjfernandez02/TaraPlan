import Fastify from "fastify";
import { appUserForAccessToken, supabaseAuthConfigured } from "./auth.js";
import { database } from "./database.js";
import { consumeRateLimit } from "./rateLimit.js";
import {
  beginIdempotentRequest,
  releaseIdempotentRequest,
  saveIdempotentResponse,
} from "./idempotency.js";

export const app = Fastify({ logger: true, bodyLimit: 5 * 1024 * 1024 });

const defaultOrigins = process.env.NODE_ENV === "production"
  ? ["https://taraplano.vercel.app"]
  : ["http://localhost:5173", "http://127.0.0.1:5173", "https://taraplano.vercel.app"];
const allowedOrigins = new Set([
  ...defaultOrigins,
  ...(process.env.CORS_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean),
]);

app.addHook("onRequest", async (request, reply) => {
  const origin = request.headers.origin;
  const originAllowed = !origin || allowedOrigins.has(origin);
  if (origin && originAllowed) {
    reply.header("Access-Control-Allow-Origin", origin);
    reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    reply.header("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key, Authorization");
    reply.header("Vary", "Origin");
  }
  if (request.method === "OPTIONS") {
    if (!originAllowed) return reply.code(403).send();
    reply.code(204).send();
    return;
  }
});

app.addHook("preHandler", async (request, reply) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path === "/health" || path === "/ready") return;
  const isPublicInvitePreview = request.method === "GET" && path.startsWith("/invites/");
  const clearUnverifiedViewer = () => {
    if (isPublicInvitePreview && request.query && typeof request.query === "object")
      delete (request.query as Record<string, unknown>).userId;
  };
  const authorization = request.headers.authorization;
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!supabaseAuthConfigured) {
    if (process.env.NODE_ENV === "production" && !isPublicInvitePreview)
      return reply.code(503).send({ error: "Secure sign-in is not configured." });
    clearUnverifiedViewer();
    if (path.startsWith("/dev/") && process.env.NODE_ENV === "production")
      return reply.code(404).send({ error: "Not found." });
    return;
  }

  if (!database)
    return reply.code(503).send({ error: "The account database is not configured." });

  if (path.startsWith("/dev/"))
    return reply.code(404).send({ error: "Not found." });
  if (!bearer) {
    if (isPublicInvitePreview) {
      clearUnverifiedViewer();
      return;
    }
    return reply.code(401).send({ error: "Sign in to continue." });
  }
  try {
    const user = await appUserForAccessToken(bearer);
    if (!user) {
      if (isPublicInvitePreview) {
        clearUnverifiedViewer();
        return;
      }
      return reply.code(401).send({ error: "Your sign-in has expired. Please sign in again." });
    }
    if (request.method === "POST") {
      const limit = consumeRateLimit(`writes:${user.id}`, 120, 60_000);
      if (!limit.allowed) {
        reply.header("Retry-After", String(limit.retryAfterSeconds));
        return reply.code(429).send({ error: "Too many updates in a short time. Please wait and try again." });
      }
    }
    const body = request.body;
    if (body && typeof body === "object" && !Array.isArray(body))
      (body as Record<string, unknown>).userId = user.id;
    const query = request.query;
    if (query && typeof query === "object")
      (query as Record<string, unknown>).userId = user.id;
  } catch (error) {
    request.log.error({ err: error }, "Could not verify the Supabase sign-in token");
    if (isPublicInvitePreview) {
      clearUnverifiedViewer();
      return;
    }
    return reply.code(database ? 503 : 401).send({ error: "Could not verify your sign-in. Please try again." });
  }
});

// Creation endpoints require a stable key so client retries cannot create
// duplicate plans or expense rows.
app.addHook("preHandler", async (request, reply) => {
  const body = request.body;
  const userId = body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>).userId
    : undefined;
  const handled = await beginIdempotentRequest(request, reply, userId);
  if (handled) return reply;
});

app.addHook("onSend", saveIdempotentResponse);
app.addHook("onResponse", async (request) => {
  await releaseIdempotentRequest(request);
});
