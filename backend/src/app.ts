import Fastify from "fastify";
import { appUserForAccessToken, supabaseAuthConfigured } from "./auth.js";
import { database } from "./database.js";

export const app = Fastify({ logger: true, bodyLimit: 5 * 1024 * 1024 });

app.addHook("onRequest", async (request, reply) => {
  reply.header("Access-Control-Allow-Origin", request.headers.origin ?? "*");
  reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  reply.header("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key, Authorization");
  reply.header("Vary", "Origin");
  if (request.method === "OPTIONS") {
    reply.code(204).send();
    return;
  }
});

app.addHook("preHandler", async (request, reply) => {
  const path = new URL(request.url, "http://localhost").pathname;
  if (path === "/health") return;
  const isPublicInvitePreview = request.method === "GET" && path.startsWith("/invites/");
  const authorization = request.headers.authorization;
  const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

  if (!supabaseAuthConfigured) {
    if (process.env.NODE_ENV === "production" && !isPublicInvitePreview)
      return reply.code(503).send({ error: "Secure sign-in is not configured." });
    if (path.startsWith("/dev/") && process.env.NODE_ENV === "production")
      return reply.code(404).send({ error: "Not found." });
    return;
  }

  if (!database)
    return reply.code(503).send({ error: "The account database is not configured." });

  if (path.startsWith("/dev/"))
    return reply.code(404).send({ error: "Not found." });
  if (!bearer) {
    if (isPublicInvitePreview) return;
    return reply.code(401).send({ error: "Sign in to continue." });
  }
  try {
    const user = await appUserForAccessToken(bearer);
    if (!user) {
      if (isPublicInvitePreview) return;
      return reply.code(401).send({ error: "Your sign-in has expired. Please sign in again." });
    }
    const body = request.body;
    if (body && typeof body === "object" && !Array.isArray(body))
      (body as Record<string, unknown>).userId = user.id;
    const query = request.query;
    if (query && typeof query === "object")
      (query as Record<string, unknown>).userId = user.id;
  } catch (error) {
    request.log.error({ err: error }, "Could not verify the Supabase sign-in token");
    if (isPublicInvitePreview) return;
    return reply.code(database ? 503 : 401).send({ error: "Could not verify your sign-in. Please try again." });
  }
});
