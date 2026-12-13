import type { Session } from "@supabase/supabase-js";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "../backend/supabase";
import { fetchProfile } from "./profileApi";
import { readRecoveringUserId, saveRecoveringUserId } from "./recoveryFlag";
import type { AuthState, Profile, ProfileState } from "./types";

type AuthContextValue = {
  state: AuthState;
  /** Reloads the signed-in user's profile (e.g. after a failed load). */
  refreshProfile: () => Promise<void>;
  /** Replaces the cached profile after the app has updated it. */
  setProfile: (profile: Profile) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Keeps track of who is signed in. Wraps the layout of the screens that need it (for now the
 * community section; it can move to the root layout when the modules are combined).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  // undefined = the saved session has not been read yet.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // undefined = the saved flag has not been read yet.
  const [recoveringUserId, setRecoveringUserId] = useState<string | null | undefined>(undefined);
  // Stored with the user it belongs to, so switching accounts never shows the old profile.
  const [profileEntry, setProfileEntry] = useState<{ userId: string; state: ProfileState } | null>(null);
  const userId = session?.user.id ?? null;
  const recovering = userId !== null && recoveringUserId === userId;

  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    // The saved flag is read first so the restored session can be checked against it.
    readRecoveringUserId().then((savedFlag) => {
      if (cancelled) return;
      // Fires once with the saved session (INITIAL_SESSION), then on every change.
      const { data } = supabase.auth.onAuthStateChange((event, next) => {
        if (event === "INITIAL_SESSION") {
          const stillRecovering = savedFlag !== null && savedFlag === next?.user.id;
          setRecoveringUserId(stillRecovering ? savedFlag : null);
          if (savedFlag !== null && !stillRecovering) saveRecoveringUserId(null);
        } else if (event === "PASSWORD_RECOVERY" && next) {
          setRecoveringUserId(next.user.id);
          saveRecoveringUserId(next.user.id);
        } else if (event === "USER_UPDATED" || event === "SIGNED_OUT") {
          setRecoveringUserId(null);
          saveRecoveringUserId(null);
        }
        setSession(next);
      });
      unsubscribe = () => data.subscription.unsubscribe();
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  const loadProfile = useCallback(async (id: string) => {
    const result = await fetchProfile(id);
    setProfileEntry({
      userId: id,
      state: result.ok ? { status: "loaded", profile: result.value } : { status: "error", message: result.message },
    });
  }, []);

  useEffect(() => {
    if (!userId || recovering) return;
    let cancelled = false;
    fetchProfile(userId).then((result) => {
      if (cancelled) return;
      setProfileEntry({
        userId,
        state: result.ok ? { status: "loaded", profile: result.value } : { status: "error", message: result.message },
      });
    });
    return () => {
      cancelled = true;
    };
  }, [userId, recovering]);

  const refreshProfile = useCallback(async () => {
    if (!userId) return;
    setProfileEntry({ userId, state: { status: "loading" } });
    await loadProfile(userId);
  }, [loadProfile, userId]);

  const setProfile = useCallback((profile: Profile) => {
    setProfileEntry({ userId: profile.id, state: { status: "loaded", profile } });
  }, []);

  const state = useMemo<AuthState>(() => {
    if (session === undefined || recoveringUserId === undefined) return { status: "loading" };
    if (session === null) return { status: "signedOut" };
    if (recovering) return { status: "recovering", session };
    const profile: ProfileState =
      profileEntry && profileEntry.userId === session.user.id ? profileEntry.state : { status: "loading" };
    return { status: "signedIn", session, profile };
  }, [profileEntry, recovering, recoveringUserId, session]);

  const value = useMemo(() => ({ state, refreshProfile, setProfile }), [refreshProfile, setProfile, state]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside <AuthProvider>.");
  return value;
}
