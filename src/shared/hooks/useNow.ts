import { useEffect, useState } from "react";
import { AppState } from "react-native";

/**
 * The current time, refreshed every `intervalMs` while the app is in the foreground.
 * The timer stops in the background (saves battery) and the time updates
 * immediately when the user comes back.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      stop();
      setNow(new Date());
      timer = setInterval(() => setNow(new Date()), intervalMs);
    };
    const stop = () => {
      if (timer) clearInterval(timer);
      timer = undefined;
    };

    if (AppState.currentState === "active") start();
    const sub = AppState.addEventListener("change", (state) =>
      state === "active" ? start() : stop(),
    );
    return () => {
      stop();
      sub.remove();
    };
  }, [intervalMs]);

  return now;
}
