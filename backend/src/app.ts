import Fastify from "fastify";

export const app = Fastify({ logger: true, bodyLimit: 5 * 1024 * 1024 });

app.addHook("onRequest", async (request, reply) => {
  reply.header("Access-Control-Allow-Origin", request.headers.origin ?? "*");
  reply.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  reply.header("Access-Control-Allow-Headers", "Content-Type, Idempotency-Key");
  reply.header("Vary", "Origin");
  if (request.method === "OPTIONS") {
    reply.code(204).send();
    return;
  }
});
