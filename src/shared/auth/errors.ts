/**
 * Turns Supabase errors into messages a user can act on. Codes were checked against the real
 * project: auth errors carry `code` (e.g. "invalid_credentials"), database errors carry a
 * Postgres code (e.g. "23505" for a duplicate username).
 */

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: "Wrong email or password.",
  email_not_confirmed: "Confirm your email first: enter the code we sent you.",
  otp_expired: "That code is wrong or has expired. Check the email or ask for a new code.",
  weak_password: "That password is too weak. Use at least 8 characters.",
  same_password: "Choose a password different from your current one.",
  user_already_exists: "An account with this email already exists. Sign in instead.",
  email_exists: "An account with this email already exists. Sign in instead.",
  over_email_send_rate_limit: "Too many emails were sent. Wait a few minutes and try again.",
  over_request_rate_limit: "Too many attempts. Wait a minute and try again.",
  validation_failed: "Check what you entered and try again.",
};

const DATABASE_MESSAGES: Record<string, string> = {
  "23505": "That username is taken. Try another one.",
  "23514": "That value isn't allowed. Check the format and try again.",
};

const NETWORK_MESSAGE = "No connection to the server. Check your internet and try again.";
const FALLBACK_MESSAGE = "Something went wrong. Please try again.";

type ErrorLike = { code?: unknown; name?: unknown; message?: unknown; status?: unknown };

export function authErrorMessage(error: unknown): string {
  if (!error || typeof error !== "object") return FALLBACK_MESSAGE;
  const { code, name, message } = error as ErrorLike;
  if (typeof code === "string") {
    if (AUTH_MESSAGES[code]) return AUTH_MESSAGES[code];
    if (DATABASE_MESSAGES[code]) return DATABASE_MESSAGES[code];
  }
  if (name === "AuthRetryableFetchError" || (typeof message === "string" && /network request failed|failed to fetch/i.test(message))) {
    return NETWORK_MESSAGE;
  }
  return FALLBACK_MESSAGE;
}
