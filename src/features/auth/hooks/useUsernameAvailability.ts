import { useEffect, useState } from "react";
import { isUsernameAvailable, normalizeUsername, validateUsername } from "@/shared/auth";

export type UsernameAvailability = "idle" | "invalid" | "checking" | "available" | "taken" | "unknown";

/** Wait this long after the last keystroke before asking the server. */
const PAUSE_MS = 400;

/**
 * Checks while the user types whether a username is free. Only valid usernames are sent, and
 * only after a short pause; results for older text are ignored.
 */
export function useUsernameAvailability(username: string, currentUserId: string | null): UsernameAvailability {
  const name = normalizeUsername(username);
  const valid = name.length > 0 && validateUsername(name) === null;
  const [result, setResult] = useState<{ name: string; availability: UsernameAvailability } | null>(null);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const response = await isUsernameAvailable(name, currentUserId);
      if (cancelled) return;
      setResult({ name, availability: !response.ok ? "unknown" : response.value ? "available" : "taken" });
    }, PAUSE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentUserId, name, valid]);

  if (name.length === 0) return "idle";
  if (!valid) return "invalid";
  return result?.name === name ? result.availability : "checking";
}
