/**
 * Auth: public API. Other modules import only from here.
 * - AuthProvider / useAuth: who is signed in, their profile, and the auth status.
 * - authApi: sign up, confirm email, sign in, sign out, reset or change password.
 * - profileApi: load the profile, choose a username, edit the profile and its photo.
 */
export { AuthProvider, useAuth } from "./AuthProvider";
export {
  changePassword,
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
export {
  avatarUrl,
  fetchProfile,
  isUsernameAvailable,
  removeAvatar,
  setAvatar,
  setUsername,
  updateProfile,
} from "./profileApi";
export type { AuthState, Profile, ProfileState, Result } from "./types";
export {
  MAX_BIO_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  normalizeBio,
  normalizeCode,
  normalizeEmail,
  normalizeUsername,
  validateBio,
  validateCode,
  validateEmail,
  validatePassword,
  validatePasswordConfirmation,
  validateUsername,
} from "./validation";
