import type { User } from "@supabase/supabase-js";

// ============================================================
// AVATAR RESOLUTION (Google photo or nothing)
// ============================================================
//
// Single source for "the user's email profile picture":
// Google sign-ins carry avatar_url (fallback: picture) in
// user_metadata, and sometimes only inside identity_data.
// Email/password accounts carry nothing — callers render the
// initial-letter fallback instead.
//
// Pure and total: every input maps to a URL or null, so it
// is unit-tested directly and the UI never branches on
// auth provider.
// ============================================================

type AvatarUser =
  | Pick<User, "user_metadata" | "identities">
  | null;

const readString = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const readAvatarFromRecord = (
  record: Record<string, unknown> | null | undefined,
): string | null => {
  if (!record || typeof record !== "object") return null;
  for (const key of ["avatar_url", "picture"]) {
    const value = readString(record[key]);
    if (value) return value;
  }
  return null;
};

export const resolveAvatarPhotoUrl = (
  user: AvatarUser,
): string | null => {
  const metadata = (user?.user_metadata ?? null) as
    | Record<string, unknown>
    | null;
  const fromMetadata = readAvatarFromRecord(metadata);
  if (fromMetadata) return fromMetadata;

  const identities = user?.identities;
  if (Array.isArray(identities)) {
    for (const identity of identities) {
      const identityData = (
        identity as { identity_data?: unknown }
      )?.identity_data as
        | Record<string, unknown>
        | null
        | undefined;
      const fromIdentity =
        readAvatarFromRecord(identityData);
      if (fromIdentity) return fromIdentity;
    }
  }

  return null;
};

// First alphanumeric of the display name, uppercased.
// Empty/blank names fall back to "?" so the circle is never
// blank (a11y label still carries the full signed-in text).
export const avatarInitialForName = (
  name: string | null,
): string => {
  if (!name) {
    return "?";
  }

  const match = name.match(/[A-Za-z0-9]/);

  return match ? match[0].toUpperCase() : "?";
};
