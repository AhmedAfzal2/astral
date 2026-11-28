import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { wrap180 } from "../math/angles";
import type { ObserverLocation, SensorStatus } from "../types";

export type ObserverState = {
  status: SensorStatus;
  observer: ObserverLocation | null;
  /**
   * Magnetic declination in degrees (east positive), or null until known.
   * Taken from the OS (true heading − magnetic heading), which uses a geomagnetic model.
   */
  declination: number | null;
};

/** One-shot GPS fix plus magnetic declination. Location barely changes during a session. */
export function useObserverLocation(): ObserverState {
  const [state, setState] = useState<ObserverState>({
    status: "initializing",
    observer: null,
    declination: null,
  });

  useEffect(() => {
    let cancelled = false;
    let headingSub: Location.LocationSubscription | undefined;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        setState((s) => ({ ...s, status: "permission-denied" }));
        return;
      }

      try {
        const { coords } = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (cancelled) return;
        setState((s) => ({
          ...s,
          status: "ready",
          observer: {
            latitude: coords.latitude,
            longitude: coords.longitude,
            height: coords.altitude ?? 0,
          },
        }));
      } catch {
        if (!cancelled) setState((s) => ({ ...s, status: "unavailable" }));
        return;
      }

      headingSub = await Location.watchHeadingAsync(({ trueHeading, magHeading }) => {
        // trueHeading is -1 until the OS knows the location.
        if (trueHeading < 0 || magHeading < 0) return;
        const declination = wrap180(trueHeading - magHeading);
        setState((s) =>
          s.declination !== null && Math.abs(s.declination - declination) < 0.1
            ? s
            : { ...s, declination },
        );
      });
      if (cancelled) headingSub.remove();
    })();

    return () => {
      cancelled = true;
      headingSub?.remove();
    };
  }, []);

  return state;
}
