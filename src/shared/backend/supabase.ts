import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { AppState } from "react-native";
import { encryptedStorage } from "./encryptedStorage";

/**
 * The one Supabase client for the whole app (database, sign-in, storage).
 * Values come from .env.local (see .env.example). The publishable key is meant to be in the
 * app; access is controlled by the database's row level security policies.
 */

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    "Supabase is not configured: copy .env.example to .env.local, fill in " +
      "EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY, then restart Expo.",
  );
}

export const supabase = createClient(url, publishableKey, {
  auth: {
    storage: encryptedStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Refresh the sign-in only while the app is in the foreground; there are no timers to keep
// it fresh in the background, and it resumes when the app is opened again.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
