import { supabase } from "./supabase";

const localApi = "http://localhost:3001";

// Vite exposes only variables prefixed with VITE_ to browser code.
export const API_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, "") || localApi;

export async function authFetch(
  input: RequestInfo | URL,
  options: RequestInit = {},
): Promise<Response> {
  const session = await supabase?.auth.getSession();
  const accessToken = session?.data.session?.access_token;
  return fetch(input, {
    ...options,
    headers: {
      ...(options.headers ?? {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? "GET").toUpperCase();
  const needsIdempotencyKey = method === "POST" &&
    (path === "/plans" || /^\/groups\/[^/]+\/expenses(?:\?|$)/.test(path));
  let idempotencyStorageKey: string | undefined;
  let idempotencyKey: string | undefined;
  if (needsIdempotencyKey && typeof window !== "undefined" && typeof options.body === "string") {
    const fingerprintBytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`${path}:${options.body}`),
    );
    const fingerprint = [...new Uint8Array(fingerprintBytes)]
      .map((byte) => byte.toString(16).padStart(2, "0")).join("");
    idempotencyStorageKey = `taraplano:idempotency:${fingerprint}`;
    try {
      idempotencyKey = sessionStorage.getItem(idempotencyStorageKey) ?? undefined;
      if (!idempotencyKey) {
        idempotencyKey = crypto.randomUUID();
        sessionStorage.setItem(idempotencyStorageKey, idempotencyKey);
      }
    } catch {
      idempotencyKey = crypto.randomUUID();
    }
  }
  const response = await authFetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
  });
  if (response.ok && idempotencyStorageKey) {
    try { sessionStorage.removeItem(idempotencyStorageKey); }
    catch { /* The successful request is still complete without browser storage. */ }
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error ?? "Something went wrong. Please try again.");
  }
  return data as T;
}

export const postJson = (value: unknown): RequestInit => ({
  method: "POST",
  body: JSON.stringify(value),
});

export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function localDate(): string {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}
