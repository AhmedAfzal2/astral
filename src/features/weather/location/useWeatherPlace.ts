import * as Location from "expo-location";
import { useEffect, useState } from "react";

import { WEATHER_CONFIG } from "../config";
import { usePlaceStore, usePlaceStoreReady } from "./placeStore";

export type WeatherPlace = {
  latitude: number;
  longitude: number;
  elevation: number;
  /** Area and town, e.g. "F-7, Islamabad", when the phone can look it up; otherwise null. */
  name: string | null;
  /** GPS accuracy in metres (smaller is better), null if unknown. */
  accuracyM: number | null;
  /**
   * "locating": still waiting for the phone (fallback shown meanwhile).
   * "gps": the phone's real position. "chosen": a place the user picked.
   * "default": no position available, fallback in use.
   */
  status: "locating" | "gps" | "chosen" | "default";
  /** Region and country of a chosen place, e.g. "Gilgit-Baltistan, Pakistan". */
  detail?: string | null;
};

const FALLBACK = {
  latitude: WEATHER_CONFIG.fallbackPlace.latitude,
  longitude: WEATHER_CONFIG.fallbackPlace.longitude,
  elevation: WEATHER_CONFIG.fallbackPlace.elevation,
  name: WEATHER_CONFIG.fallbackPlace.name,
  accuracyM: null,
};

function joinName(a?: string | null, b?: string | null): string | null {
  const parts = [a, b].filter((p): p is string => !!p && p.trim().length > 0);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  return unique.length ? unique.join(", ") : null;
}

async function placeName(latitude: number, longitude: number): Promise<string | null> {
  try {
    const [hit] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (!hit) return null;
    // Most specific area first (sector / neighbourhood), then the town.
    return joinName(hit.district ?? hit.subregion, hit.city ?? hit.region);
  } catch {
    return null; // offline or not supported: the coordinates are still shown
  }
}

/**
 * The place the weather screen is about: the place the user chose, or else the phone's
 * own location (the default).
 */
export function useWeatherPlace(): WeatherPlace {
  const gps = usePhonePlace();
  const chosen = usePlaceStore((s) => s.chosen);
  const hydrated = usePlaceStoreReady();
  // Until the saved choice is read (a few ms), don't start a download for the wrong place.
  if (!hydrated) return { ...gps, status: "locating" };
  if (!chosen) return gps;
  return {
    latitude: chosen.latitude,
    longitude: chosen.longitude,
    elevation: chosen.elevation ?? 0,
    name: chosen.name,
    detail: chosen.detail,
    accuracyM: null,
    status: "chosen",
  };
}

/**
 * The phone's own position, as precise as the phone allows.
 * Never blocks the UI: the fallback is shown at once, then the phone's last known
 * position, then a fresh high-accuracy fix.
 */
export function usePhonePlace(): WeatherPlace {
  const [place, setPlace] = useState<WeatherPlace>({ ...FALLBACK, status: "locating" });

  useEffect(() => {
    let cancelled = false;

    const apply = async (loc: Location.LocationObject | null) => {
      if (!loc || cancelled) return;
      const { latitude, longitude, altitude, accuracy } = loc.coords;
      const base = {
        latitude,
        longitude,
        elevation: altitude ?? 0,
        accuracyM: accuracy ?? null,
        status: "gps" as const,
      };
      // Show the new position straight away; keep the old name until the new one is known.
      setPlace((p) => ({ ...base, name: p.status === "gps" ? p.name : null }));
      const name = await placeName(latitude, longitude);
      if (!cancelled && name) setPlace((p) => ({ ...p, name }));
    };

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled) return;
      if (status !== "granted") {
        setPlace({ ...FALLBACK, status: "default" });
        return;
      }
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      await apply(last);
      const fresh = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      }).catch(() => null);
      await apply(fresh);
      if (!cancelled && !last && !fresh) setPlace({ ...FALLBACK, status: "default" });
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return place;
}
