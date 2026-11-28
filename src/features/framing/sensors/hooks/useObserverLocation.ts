import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { wrap180 } from "../math/angles";
import type { ObserverLocation, SensorStatus } from "../types";
import { useAppActive } from "./useAppActive";

export type ObserverState = {
  status: SensorStatus;
  observer: ObserverLocation | null;
  /**
   * Magnetic declination in degrees (east positive), or null until known.
   * Taken from the OS (true heading − magnetic heading), which uses a geomagnetic model.
   */
  declination: number | null;
};

/**
 * If no location at all has arrived after this long, report "unavailable".
 * A fix that arrives later still switches the status to "ready".
 */
const FRESH_FIX_TIMEOUT_MS = 30_000;

function toObserver({ coords }: Location.LocationObject): ObserverLocation {
  return {
    latitude: coords.latitude,
    longitude: coords.longitude,
    height: coords.altitude ?? 0,
  };
}

/**
 * Observer location plus magnetic declination. Never blocks on GPS:
 * 1. The OS's last known position is used immediately. Sky coordinates only need a rough
 *    location (1 km error ≈ 0.01° in RA/Dec), so even an old fix is good enough.
 * 2. A fresh fix is requested in the background and replaces it when it arrives
 *    (indoors this can take long or never happen).
 * 3. Declination comes from the compass heading stream, independent of both.
 *
 * @param enabled Set false to pause GPS/heading (e.g. screen not focused). Also pauses
 *   automatically in the background. The last known values are kept while paused.
 */
export function useObserverLocation(enabled = true): ObserverState {
  const [state, setState] = useState<ObserverState>({
    status: "initializing",
    observer: null,
    declination: null,
  });
  const appActive = useAppActive();
  const active = enabled && appActive;

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let headingSub: Location.LocationSubscription | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    let hasFreshFix = false;

    const applyFix = (location: Location.LocationObject | null, fresh: boolean) => {
      if (cancelled || !location) return;
      if (!fresh && hasFreshFix) return; // never replace a fresh fix with an older one
      if (fresh) hasFreshFix = true;
      setState((s) => ({ ...s, status: "ready", observer: toObserver(location) }));
    };

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        setState((s) => ({ ...s, status: "permission-denied" }));
        return;
      }

      // Declination: independent of our own location requests.
      Location.watchHeadingAsync(({ trueHeading, magHeading }) => {
        // trueHeading is -1 until the OS knows the location.
        if (trueHeading < 0 || magHeading < 0) return;
        const declination = wrap180(trueHeading - magHeading);
        setState((s) =>
          s.declination !== null && Math.abs(s.declination - declination) < 0.1
            ? s
            : { ...s, declination },
        );
      })
        .then((sub) => {
          if (cancelled) sub.remove();
          else headingSub = sub;
        })
        .catch(() => {
          // No compass heading available: declination stays null (0° is used meanwhile).
        });

      // Fast path: whatever the OS already knows.
      Location.getLastKnownPositionAsync()
        .then((location) => applyFix(location, false))
        .catch(() => {});

      // Slow path: a fresh fix, in the background.
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        .then((location) => applyFix(location, true))
        .catch(() => {});

      timeout = setTimeout(() => {
        if (cancelled) return;
        setState((s) => (s.observer ? s : { ...s, status: "unavailable" }));
      }, FRESH_FIX_TIMEOUT_MS);
    })();

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      headingSub?.remove();
    };
  }, [active]);

  return state;
}
