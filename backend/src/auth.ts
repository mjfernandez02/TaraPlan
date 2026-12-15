import { upsertAuthenticatedUserInDatabase } from "./repositories/planRepository.js";
import type { User } from "./domain.js";

const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "");
const publicKey =
  process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
  process.env.SUPABASE_ANON_KEY?.trim();

export const supabaseAuthConfigured = Boolean(supabaseUrl && publicKey);

export type VerifiedIdentity = {
  authUserId: string;
  email: string;
  displayName: string;
};

/** Ask Supabase Auth to validate the bearer token; never trust decoded client claims. */
export async function verifySupabaseAccessToken(
  accessToken: string,
): Promise<VerifiedIdentity | undefined> {
  if (!supabaseUrl || !publicKey) return undefined;
  const response = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      apikey: publicKey,
      Authorization: `Bearer ${accessToken}`,
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return undefined;
  const authUser = (await response.json()) as {
    id?: unknown;
    email?: unknown;
    user_metadata?: Record<string, unknown>;
  };
  if (
    typeof authUser.id !== "string" ||
    typeof authUser.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(authUser.email)
  )
    return undefined;
  const preferredName =
    authUser.user_metadata?.display_name ??
    authUser.user_metadata?.full_name ??
    authUser.user_metadata?.name;
  const displayName =
    typeof preferredName === "string" && preferredName.trim().length >= 2
      ? preferredName.trim().slice(0, 80)
      : authUser.email.split("@", 1)[0]?.slice(0, 80) || "TaraPlan member";
  return {
    authUserId: authUser.id,
    email: authUser.email.trim().toLowerCase(),
    displayName,
  };
}

export async function appUserForAccessToken(
  accessToken: string,
): Promise<User | undefined> {
  const identity = await verifySupabaseAccessToken(accessToken);
  if (!identity) return undefined;
  return upsertAuthenticatedUserInDatabase(identity);
}

export async function deleteSupabaseAuthUser(authUserId: string) {
  if (!supabaseUrl) throw new Error("SUPABASE_URL is not configured.");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceKey)
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for account deletion.");
  const response = await fetch(
    `${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authUserId)}`,
    {
      method: "DELETE",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      signal: AbortSignal.timeout(8_000),
    },
  );
  if (!response.ok)
    throw new Error("Supabase could not delete the sign-in account.");
}
