/** Display helpers. Times show in the phone's own time zone and language. */

export function clock(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/**
 * Hour only, for graph labels, in the phone's own style: "7 pm" on a 12-hour phone,
 * "19" on a 24-hour phone.
 */
export function hourLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric" }).replace(/\s?([AaPp])\.?\s?[Mm]\.?$/, (_, x: string) => ` ${x.toLowerCase()}m`);
}

export function pct(x: number | null | undefined): string {
  return x == null ? "–" : `${Math.round(x * 100)}%`;
}

export function coords(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(4)}° ${ns}, ${Math.abs(lon).toFixed(4)}° ${ew}`;
}

/** "5 min ago", "2 h ago", or a time for older data. */
export function ago(ms: number, now: number): string {
  const min = Math.round((now - ms) / 60_000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.round(min / 60)} h ago`;
  return new Date(ms).toLocaleString(undefined, { weekday: "short", hour: "2-digit", minute: "2-digit" });
}
