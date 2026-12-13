import { useCallback, useEffect, useState } from "react";

/**
 * Seconds left before an action may run again. Supabase allows one email per address per
 * 60 seconds, so "resend code" buttons wait for this.
 */
export function useCooldown(seconds: number, startActive = true) {
  const [endsAt, setEndsAt] = useState<number | null>(() => (startActive ? Date.now() + seconds * 1000 : null));
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  const remaining = endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000));
  const restart = useCallback(() => {
    setNow(Date.now());
    setEndsAt(Date.now() + seconds * 1000);
  }, [seconds]);

  return { remaining, restart };
}
