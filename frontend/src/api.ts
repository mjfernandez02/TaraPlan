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
  const response = await authFetch(`${API_URL}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
  });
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
