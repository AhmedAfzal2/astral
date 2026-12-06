import { supabase } from "../backend/supabase";
import { authErrorMessage } from "./errors";
import type { Result } from "./types";
import { normalizeCode, normalizeEmail } from "./validation";

function failure(error: unknown): { ok: false; message: string; code?: string } {
  const code = (error as { code?: unknown } | null)?.code;
  return { ok: false, message: authErrorMessage(error), code: typeof code === "string" ? code : undefined };
}

/**
 * Creates an account. With email confirmation on, Supabase emails a code and there is no
 * session yet ("verify"). For an email that already has an account, Supabase hides this on
 * purpose and returns a user with no identities, which is reported as an error here.
 */
export async function signUp(email: string, password: string): Promise<Result<"verify" | "signedIn">> {
  const { data, error } = await supabase.auth.signUp({ email: normalizeEmail(email), password });
  if (error) return failure(error);
  if (data.session) return { ok: true, value: "signedIn" };
  if (data.user && data.user.identities?.length === 0) return failure({ code: "user_already_exists" });
  return { ok: true, value: "verify" };
}

export async function verifySignUpCode(email: string, code: string): Promise<Result> {
  const { error } = await supabase.auth.verifyOtp({
    email: normalizeEmail(email),
    token: normalizeCode(code),
    type: "email",
  });
  return error ? failure(error) : { ok: true, value: undefined };
}

export async function resendSignUpCode(email: string): Promise<Result> {
  const { error } = await supabase.auth.resend({ type: "signup", email: normalizeEmail(email) });
  return error ? failure(error) : { ok: true, value: undefined };
}

export async function signIn(email: string, password: string): Promise<Result> {
  const { error } = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password });
  return error ? failure(error) : { ok: true, value: undefined };
}

export async function signOut(): Promise<Result> {
  const { error } = await supabase.auth.signOut();
  return error ? failure(error) : { ok: true, value: undefined };
}

/** Emails a reset code. Succeeds even for unknown emails, so accounts can't be discovered. */
export async function requestPasswordReset(email: string): Promise<Result> {
  const { error } = await supabase.auth.resetPasswordForEmail(normalizeEmail(email));
  return error ? failure(error) : { ok: true, value: undefined };
}

/** Accepting the code signs the user in for the reset only (the provider reports "recovering"). */
export async function verifyResetCode(email: string, code: string): Promise<Result> {
  const { error } = await supabase.auth.verifyOtp({
    email: normalizeEmail(email),
    token: normalizeCode(code),
    type: "recovery",
  });
  return error ? failure(error) : { ok: true, value: undefined };
}

export async function updatePassword(password: string): Promise<Result> {
  const { error } = await supabase.auth.updateUser({ password });
  return error ? failure(error) : { ok: true, value: undefined };
}

/**
 * Changes a signed-in user's password. The current password is checked by signing in with it
 * again first, so someone holding an unlocked phone can't take over the account.
 */
export async function changePassword(email: string, currentPassword: string, newPassword: string): Promise<Result> {
  const check = await supabase.auth.signInWithPassword({ email: normalizeEmail(email), password: currentPassword });
  if (check.error) {
    return check.error.code === "invalid_credentials"
      ? { ok: false, message: "Your current password is wrong.", code: "invalid_credentials" }
      : failure(check.error);
  }
  return updatePassword(newPassword);
}
