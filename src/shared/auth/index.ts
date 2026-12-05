/**
 * Auth: public API. Other modules import only from here.
 * - AuthProvider / useAuth: who is signed in, their profile, and the auth status.
 * - authApi: sign up, confirm email, sign in, sign out, reset password.
 * - profileApi: load the profile, choose a username.
 */
export { AuthProvider, useAuth } from "./AuthProvider";
export {
  requestPasswordReset,
  resendSignUpCode,
  signIn,
  signOut,
  signUp,
  updatePassword,
  verifyResetCode,
  verifySignUpCode,
} from "./authApi";
export { authErrorMessage } from "./errors";
export { fetchProfile, isUsernameAvailable, setUsername } from "./profileApi";
export type { AuthState, Profile, ProfileState, Result } from "./types";
export {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  normalizeCode,
  normalizeEmail,
  normalizeUsername,
  validateCode,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
  validateUsername,
} from "./validation";
