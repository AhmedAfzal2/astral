import type { Session } from "@supabase/supabase-js";

/** A row of public.profiles. `username` is null until the user picks one after sign-up. */
export type Profile = {
  id: string;
  username: string | null;
  display_name: string | null;
  bio: string | null;
  /** The profile photo in the avatars bucket, or null for none. */
  avatar_path: string | null;
};

export type ProfileState =
  | { status: "loading" }
  | { status: "loaded"; profile: Profile }
  | { status: "error"; message: string };

/**
 * - loading: the saved session is still being read from the phone (a few ms).
 * - recovering: a password reset code was accepted; the user must choose a new password.
 */
export type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "recovering"; session: Session }
  | { status: "signedIn"; session: Session; profile: ProfileState };

/** Result of an auth action: either a value or a message to show the user. */
export type Result<T = void> =
  | { ok: true; value: T }
  | { ok: false; message: string; code?: string };
