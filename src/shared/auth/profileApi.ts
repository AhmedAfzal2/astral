import { supabase } from "../backend/supabase";
import { authErrorMessage } from "./errors";
import type { Profile, Result } from "./types";
import { normalizeBio, normalizeUsername } from "./validation";

const PROFILE_COLUMNS = "id, username, display_name, bio, avatar_url";

export async function fetchProfile(userId: string): Promise<Result<Profile>> {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .single<Profile>();
  return error ? { ok: false, message: authErrorMessage(error), code: error.code } : { ok: true, value: data };
}

/**
 * Whether a username is free (or already belongs to `currentUserId`). Usernames are public, so
 * this reveals nothing new. The unique rule in the database is still the final check.
 */
export async function isUsernameAvailable(username: string, currentUserId: string | null): Promise<Result<boolean>> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", normalizeUsername(username))
    .limit(1);
  if (error) return { ok: false, message: authErrorMessage(error), code: error.code };
  return { ok: true, value: data.length === 0 || data[0].id === currentUserId };
}

/** Changes the username and bio. An empty bio is saved as no bio. */
export async function updateProfile(userId: string, changes: { username: string; bio: string }): Promise<Result<Profile>> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ username: normalizeUsername(changes.username), bio: normalizeBio(changes.bio) })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single<Profile>();
  return error ? { ok: false, message: authErrorMessage(error), code: error.code } : { ok: true, value: data };
}

export async function setUsername(userId: string, username: string): Promise<Result<Profile>> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ username: normalizeUsername(username) })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single<Profile>();
  return error ? { ok: false, message: authErrorMessage(error), code: error.code } : { ok: true, value: data };
}
