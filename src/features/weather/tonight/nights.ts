import { Body, Observer, SearchAltitude } from "astronomy-engine";

import { WEATHER_CONFIG } from "../config";

/**
 * Which nights the user can pick. Uses the same rule as the weather API:
 * - a night of date D runs from local SOLAR noon on D to the next solar noon
 *   (solar noon = 12:00 UTC − longitude/15 h), so no time-zone tables are needed and it
 *   works the same in any country;
 * - but once that night's dark hours are over (the Sun has climbed back above
 *   WEATHER_CONFIG.darkSunAltDeg in the morning), "Tonight" is the coming night. So at 2 am
 *   you still see the night you are in, and at 10 am you see this evening.
 *   With no darkness at all (summer far north) it switches at sunrise; with no sunrise, at solar noon.
 */

export type NightRef = {
  /** YYYY-MM-DD, the date the night starts, exactly what the API's `night=` expects. */
  iso: string;
  /** Tonight = 0, tomorrow night = 1, ... */
  offset: number;
};

export type NightPlace = { latitude: number; longitude: number };

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const SUNRISE_ALT_DEG = -0.833;

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** UTC midnight of the date whose solar-noon-to-solar-noon night contains `now`. */
function solarNightDay(now: Date, longitude: number): number {
  const d = new Date(now.getTime() + (longitude / 15) * HOUR_MS - 12 * HOUR_MS);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** When night `dayMs` stops being useful: Sun above the dark limit, else sunrise, else null. */
export function morningEndOfNight(dayMs: number, place: NightPlace): Date | null {
  const observer = new Observer(place.latitude, place.longitude, 0);
  // Local solar midnight = 24:00 UTC on that date − longitude/15 h.
  const midnight = new Date(dayMs + DAY_MS - (place.longitude / 15) * HOUR_MS);
  for (const alt of [WEATHER_CONFIG.darkSunAltDeg, SUNRISE_ALT_DEG]) {
    const t = SearchAltitude(Body.Sun, observer, +1, midnight, 0.5, alt);
    if (t) return t.date;
  }
  return null;
}

export function upcomingNights(now: Date, place: NightPlace, count: number): NightRef[] {
  let startDay = solarNightDay(now, place.longitude);
  const end = morningEndOfNight(startDay, place);
  if (end && now.getTime() >= end.getTime()) startDay += DAY_MS;
  return Array.from({ length: count }, (_, i) => ({ iso: isoDate(startDay + i * DAY_MS), offset: i }));
}

/** "Tonight", then short weekday + day in the phone's language, e.g. "Thu 10". */
export function nightLabel(night: NightRef): string {
  if (night.offset === 0) return "Tonight";
  return new Date(`${night.iso}T12:00:00Z`).toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
