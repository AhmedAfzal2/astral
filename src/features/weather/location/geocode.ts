import { useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";

import { useDebounced } from "@/shared/hooks/useDebounced";

import { WEATHER_CONFIG } from "../config";
import type { SavedPlace } from "./placeStore";

/**
 * Typed coordinates, in the forms people actually write:
 * "35.42, 74.59" · "35.42 74.59" · "35.42N 74.59E" · "35.42° N, 74.59° E" · "-33.9, 151.2".
 */
export function parseCoordinates(text: string): { latitude: number; longitude: number } | null {
  const m = text
    .trim()
    .match(/^(-?\d{1,2}(?:\.\d+)?)\s*°?\s*([NSns])?\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*°?\s*([EWew])?$/);
  if (!m) return null;
  let latitude = Number(m[1]);
  let longitude = Number(m[3]);
  if (m[2] && /s/i.test(m[2])) latitude = -Math.abs(latitude);
  if (m[4] && /w/i.test(m[4])) longitude = -Math.abs(longitude);
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

type GeoResult = {
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  country?: string;
  admin1?: string;
};

/** Phone language for place names ("en", "ur", ...); the service falls back to English. */
function language(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 2) || "en";
  } catch {
    return "en";
  }
}

/**
 * Towns, villages and areas worldwide by name (Open-Meteo geocoding, built on GeoNames;
 * free, no key). Works the same in every country.
 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<SavedPlace[]> {
  const url =
    `${WEATHER_CONFIG.geocodingUrl}?count=8&format=json` +
    `&language=${language()}&name=${encodeURIComponent(query)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Place search failed (${res.status})`);
  const body = (await res.json()) as { results?: GeoResult[] };
  return (body.results ?? []).map((r) => ({
    name: r.name,
    detail: [r.admin1, r.country].filter((x, i, a) => x && a.indexOf(x) === i).join(", ") || null,
    latitude: r.latitude,
    longitude: r.longitude,
    elevation: r.elevation ?? null,
  }));
}

/** Search as you type: waits for a short pause, caches results, cancels outdated requests. */
export function usePlaceSearch(query: string) {
  const q = useDebounced(query.trim(), 350);
  const enabled = q.length >= 2 && parseCoordinates(q) == null;
  return useQuery({
    queryKey: ["weather", "geocode", q.toLowerCase()],
    queryFn: ({ signal }) => searchPlaces(q, signal),
    enabled,
    staleTime: 7 * 24 * 3_600_000,
    retry: 0,
  });
}

/** A readable name for typed coordinates, from the phone's own lookup; null if unknown. */
export async function nameForCoordinates(
  latitude: number,
  longitude: number,
): Promise<{ name: string; detail: string | null } | null> {
  try {
    const [hit] = await Location.reverseGeocodeAsync({ latitude, longitude });
    if (!hit) return null;
    const name = hit.district ?? hit.city ?? hit.subregion ?? hit.region;
    if (!name) return null;
    const detail = [hit.region, hit.country].filter((x, i, a) => x && x !== name && a.indexOf(x) === i).join(", ");
    return { name, detail: detail || null };
  } catch {
    return null;
  }
}
