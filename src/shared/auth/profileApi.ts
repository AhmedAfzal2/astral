import { randomUUID } from "expo-crypto";
import { supabase } from "../backend/supabase";
import { authErrorMessage } from "./errors";
import type { Profile, Result } from "./types";
import { normalizeBio, normalizeUsername } from "./validation";

const PROFILE_COLUMNS = "id, username, display_name, bio, avatar_path";
const AVATAR_BUCKET = "avatars";

function failure(error: { code?: string }): { ok: false; message: string; code?: string } {
  return { ok: false, message: authErrorMessage(error), code: error.code };
}

/** Public link of a profile photo. Names are random, so a new photo never shows a cached old one. */
export function avatarUrl(path: string): string {
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function saveAvatarPath(userId: string, path: string | null): Promise<Result<Profile>> {
  const { data, error } = await supabase
    .from("profiles")
    .update({ avatar_path: path })
    .eq("id", userId)
    .select(PROFILE_COLUMNS)
    .single<Profile>();
  return error ? failure(error) : { ok: true, value: data };
}

/**
 * Uploads a new profile photo (a square JPEG), points the profile at it, then deletes the old
 * one. If the profile can't be updated, the upload is removed again. If deleting the old file
 * fails, the profile is still correct; that file is no longer linked from anywhere.
 */
export async function setAvatar(userId: string, previousPath: string | null, jpeg: Uint8Array): Promise<Result<Profile>> {
  const storage = supabase.storage.from(AVATAR_BUCKET);
  const path = `${userId}/${randomUUID()}.jpg`;
  const upload = await storage.upload(path, jpeg, { contentType: "image/jpeg", upsert: false });
  if (upload.error) return { ok: false, message: authErrorMessage(upload.error) };

  const saved = await saveAvatarPath(userId, path);
  if (!saved.ok) {
    await storage.remove([path]);
    return saved;
  }
  if (previousPath) await storage.remove([previousPath]);
  return saved;
}

/** Removes the profile photo, then its file. */
export async function removeAvatar(userId: string, previousPath: string | null): Promise<Result<Profile>> {
  const saved = await saveAvatarPath(userId, null);
  if (saved.ok && previousPath) await supabase.storage.from(AVATAR_BUCKET).remove([previousPath]);
  return saved;
}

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
