import { useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";

import { useDebounced } from "@/shared/hooks/useDebounced";

import { WEATHER_CONFIG } from "../config";

/**
 * Place search for the location picker, Google Maps style: suggestions while typing,
 * then exact coordinates for the one tapped. The app asks our own weather-api, which uses
 * Google Places when it has a key (kept on the server), otherwise free OpenStreetMap +
 * GeoNames search. The app works the same either way.
 */

export type PlaceSuggestion = {
  id: string;
  /** Main line, e.g. "Naran". */
  name: string;
  /** Second line, e.g. "Khyber Pakhtunkhwa, Pakistan". */
  detail: string | null;
  /** Given straight away by the free search; Google needs `resolvePlace` first. */
  lat?: number | null;
  lon?: number | null;
};

/** "google" or "free": decides the credit line under the results. */
export type PlaceResults = { provider: string; suggestions: PlaceSuggestion[] };

export type ResolvedPlace = PlaceSuggestion & { lat: number; lon: number };

/** A search failure, with a message that can be shown as is. */
export class PlaceSearchError extends Error {
  constructor(message: string, readonly kind: "offline" | "off" | "server") {
    super(message);
    this.name = "PlaceSearchError";
  }
}

/**
 * One "session" per visit to the picker: Google bills all the typing plus the final tap
 * as one search when they share this token. Version-4-UUID shaped (Google's advice).
 */
export function newSessionToken(): string {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Phone language for place names ("en", "ur", ...). */
function language(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.split("-")[0] || "en";
  } catch {
    return "en";
  }
}

async function getJson<T>(path: string, params: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<T> {
  const base = WEATHER_CONFIG.apiBaseUrl;
  if (!base) throw new PlaceSearchError("The Astral server address isn't set (EXPO_PUBLIC_WEATHER_API_URL).", "off");
  const query = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join("&");
  let res: Response;
  try {
    res = await fetch(`${base}${path}?${query}`, { signal, headers: { Accept: "application/json" } });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new PlaceSearchError("Can't reach the Astral server, so search is offline.", "offline");
  }
  if (!res.ok) {
    const detail = await res
      .json()
      .then((b: { detail?: unknown }) => (typeof b.detail === "string" ? b.detail : null))
      .catch(() => null);
    throw new PlaceSearchError(detail ?? `Place search error (${res.status}).`, "server");
  }
  return (await res.json()) as T;
}

/** Suggestions for what's typed so far, nearest first around `near`. */
export async function suggestPlaces(
  q: string,
  near: { latitude: number; longitude: number } | null,
  session: string,
  signal?: AbortSignal,
): Promise<PlaceResults> {
  return getJson<PlaceResults>(
    "/v1/places/suggest",
    { q, lat: near?.latitude, lon: near?.longitude, lang: language(), session },
    signal,
  );
}

/**
 * Exact coordinates of the tapped suggestion: straight from the suggestion when it has
 * them (free search), else one call to the server (Google; closes the billing session).
 */
export function resolvePlace(s: PlaceSuggestion, session: string): Promise<ResolvedPlace> {
  if (s.lat != null && s.lon != null) return Promise.resolve({ ...s, lat: s.lat, lon: s.lon });
  return getJson<ResolvedPlace>("/v1/places/resolve", { id: s.id, session });
}

/** Credit line required by each data source. */
export function placeCredit(provider: string | undefined): string {
  return provider === "google" ? "Results: Google Maps" : "Results: © OpenStreetMap contributors, GeoNames";
}

/** Search as you type: waits for a short pause, caches, cancels outdated requests. */
export function usePlaceSearch(query: string, near: { latitude: number; longitude: number } | null, session: string) {
  const q = useDebounced(query.trim(), 250);
  const enabled = q.length >= 2 && parseCoordinates(q) == null;
  const lat = near ? Math.round(near.latitude * 10) / 10 : null;
  const lon = near ? Math.round(near.longitude * 10) / 10 : null;
  return useQuery({
    queryKey: ["weather", "places", q.toLowerCase(), lat, lon],
    queryFn: ({ signal }) => suggestPlaces(q, lat != null && lon != null ? { latitude: lat, longitude: lon } : null, session, signal),
    enabled,
    staleTime: 10 * 60_000,
    gcTime: 10 * 60_000,
    retry: 0,
    placeholderData: (previous) => previous, // keep old suggestions while the next ones load
    meta: { persist: false }, // not saved on the phone (Google results are for this search only)
  });
}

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
