import { type RefObject, useEffect, useState } from "react";

/**
 * Copies `ref.current` into React state every `intervalMs`.
 * Lets high-rate sensor data live in refs while the UI refreshes at a calm rate.
 *
 * `initialValue` is shown until the first tick (refs must not be read during render).
 */
export function useRefSnapshot<T>(ref: RefObject<T>, initialValue: T, intervalMs: number): T {
  const [snapshot, setSnapshot] = useState<T>(initialValue);

  useEffect(() => {
    const id = setInterval(() => setSnapshot(ref.current), intervalMs);
    return () => clearInterval(id);
  }, [ref, intervalMs]);

  return snapshot;
}
