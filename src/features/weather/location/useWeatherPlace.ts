import * as Location from "expo-location";
import { useEffect, useState } from "react";

import { WEATHER_CONFIG } from "../config";

export type WeatherPlace = {
  latitude: number;
  longitude: number;
  elevation: number;
  /** Town or area name when the phone can look it up, otherwise null. */
  name: string | null;
  /** "default" means the phone gave no location and the fallback is shown. */
  source: "gps" | "default";
};

const FALLBACK: WeatherPlace = { ...WEATHER_CONFIG.fallbackPlace, source: "default" };

async function placeName(lat: number, lon: number): Promise<string | null> {
  try {
    const [hit] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lon });
    return hit?.city ?? hit?.subregion ?? hit?.region ?? null;
  } catch {
    return null; // offline or not supported: coordinates still work
  }
}

/**
 * The place the weather screen is about. Never blocks the UI:
 * shows the fallback immediately, then the phone's last known position,
 * then a fresh fix. Weather only needs a rough position (a few km is fine).
 */
export function useWeatherPlace(): WeatherPlace {
  const [place, setPlace] = useState<WeatherPlace>(FALLBACK);

  useEffect(() => {
    let cancelled = false;

    const apply = async (loc: Location.LocationObject | null) => {
      if (!loc || cancelled) return;
      const { latitude, longitude, altitude } = loc.coords;
      const base = { latitude, longitude, elevation: altitude ?? 0, source: "gps" as const };
      setPlace((p) => ({ ...base, name: p.source === "gps" ? p.name : null }));
      const name = await placeName(latitude, longitude);
      if (!cancelled) setPlace({ ...base, name });
    };

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (cancelled || status !== "granted") return;
      await apply(await Location.getLastKnownPositionAsync().catch(() => null));
      await apply(
        await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }).catch(() => null),
      );
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return place;
}
