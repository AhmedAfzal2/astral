import * as Location from "expo-location";
import { useEffect, useState } from "react";
import { magneticDeclination } from "../math/geomagnetic";
import type { ObserverLocation, SensorStatus } from "../types";
import { useAppActive } from "./useAppActive";

export type ObserverState = {
  status: SensorStatus;
  observer: ObserverLocation | null;
  /**
   * Magnetic declination in degrees (east positive), from the World Magnetic Model at the
   * observer's location. null until the location is known (or outside the model's years).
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
 * 3. Declination is calculated from the location with the World Magnetic Model, so it is
 *    known as soon as the location is, without waiting for the OS compass heading.
 *
 * @param enabled Set false to pause GPS (e.g. screen not focused). Also pauses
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
    let timeout: ReturnType<typeof setTimeout> | undefined;

    let hasFreshFix = false;

    const applyFix = (location: Location.LocationObject | null, fresh: boolean) => {
      if (cancelled || !location) return;
      if (!fresh && hasFreshFix) return; // never replace a fresh fix with an older one
      if (fresh) hasFreshFix = true;
      const observer = toObserver(location);
      const declination = magneticDeclination(
        observer.latitude,
        observer.longitude,
        observer.height,
        new Date(),
      );
      setState((s) => ({ ...s, status: "ready", observer, declination }));
    };

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        setState((s) => ({ ...s, status: "permission-denied" }));
        return;
      }

      Location.getLastKnownPositionAsync()
        .then((location) => applyFix(location, false))
        .catch(() => {});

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
    };
  }, [active]);

  return state;
}
