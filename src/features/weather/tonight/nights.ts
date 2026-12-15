/**
 * Which nights the user can pick. Uses the same rule as the weather API: a night runs from
 * local SOLAR noon to the next solar noon (solar noon = 12:00 UTC − longitude/15 h).
 * No time-zone tables needed, so it works the same in any country, and someone checking
 * at 2 am still sees the night they are in.
 */

export type NightRef = {
  /** YYYY-MM-DD, the date the night starts, exactly what the API's `night=` expects. */
  iso: string;
  /** Tonight = 0, tomorrow night = 1, ... */
  offset: number;
};

const DAY_MS = 86_400_000;

function isoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function upcomingNights(now: Date, longitude: number, count: number): NightRef[] {
  // Shift to local solar time, then step back 12 h so the "day" flips at solar noon.
  const solar = now.getTime() + (longitude / 15) * 3_600_000 - 12 * 3_600_000;
  const startDay = Date.UTC(
    new Date(solar).getUTCFullYear(),
    new Date(solar).getUTCMonth(),
    new Date(solar).getUTCDate(),
  );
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
