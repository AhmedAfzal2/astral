/**
 * Input rules for the auth screens. They match the database and Supabase settings, so most
 * mistakes are caught before a request is sent. Each returns an error message or null.
 */

/** Supabase setting: Authentication > Providers > Email > Minimum password length. */
export const MIN_PASSWORD_LENGTH = 8;
/** Passwords are hashed with bcrypt, which only uses the first 72 bytes. */
export const MAX_PASSWORD_LENGTH = 72;
/** Same rule as the check constraint on profiles.username. */
const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
/** Supabase setting: Email OTP length (6 to 10 digits). */
const CODE_PATTERN = /^\d{6,10}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | null {
  const value = normalizeEmail(email);
  if (!value) return "Enter your email address.";
  if (!EMAIL_PATTERN.test(value)) return "That doesn't look like an email address.";
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_LENGTH) {
    return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

export function validatePasswordConfirmation(password: string, confirmation: string): string | null {
  return password === confirmation ? null : "The passwords don't match.";
}

export function normalizeUsername(username: string): string {
  return username.trim().toLowerCase();
}

export function validateUsername(username: string): string | null {
  const value = normalizeUsername(username);
  if (value.length < 3) return "Use at least 3 characters.";
  if (value.length > 20) return "Use at most 20 characters.";
  if (!USERNAME_PATTERN.test(value)) return "Use only letters, numbers and underscores.";
  return null;
}

/** Same limit as the check constraint on profiles.bio. */
export const MAX_BIO_LENGTH = 300;

export function normalizeBio(bio: string): string | null {
  const value = bio.trim();
  return value === "" ? null : value;
}

export function validateBio(bio: string): string | null {
  return [...bio.trim()].length > MAX_BIO_LENGTH ? `Use at most ${MAX_BIO_LENGTH} characters.` : null;
}

export function normalizeCode(code: string): string {
  return code.replace(/\s/g, "");
}

export function validateCode(code: string): string | null {
  return CODE_PATTERN.test(normalizeCode(code)) ? null : "Enter the code from the email.";
}
