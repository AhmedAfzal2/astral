import { palette } from "@/shared/theme";

import type { FactorKey, Forecast, Hour, Verdict } from "../api/types";

/**
 * Turns the API response into exactly what the screen shows. Pure functions only,
 * so the rules are easy to read, test and explain in the report.
 */

export const VERDICT_STYLE: Record<Verdict, { word: string; color: string }> = {
  go: { word: "Go", color: palette.go },
  maybe: { word: "Maybe", color: palette.maybe },
  poor: { word: "Poor", color: palette.poor },
  no_darkness: { word: "No darkness", color: palette.poor },
};

/** Hours from sunset to sunrise (the graph doesn't need daytime). */
export function nightHours(f: Forecast): Hour[] {
  return f.hours.filter((h) => h.sun_alt_deg < 0);
}

export function inBestWindow(f: Forecast, h: Hour): boolean {
  const w = f.summary.best_window;
  if (!w) return false;
  const t = Date.parse(h.time);
  return t >= Date.parse(w.start) && t < Date.parse(w.end);
}

/** The hours the explanation is about: the best window, or all dark hours if there is none. */
function focusHours(f: Forecast): Hour[] {
  const win = f.hours.filter((h) => inBestWindow(f, h));
  return win.length ? win : f.hours.filter((h) => h.dark);
}

const mean = (xs: (number | null)[]): number | null => {
  const v = xs.filter((x): x is number => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

export type FactorRow = {
  key: FactorKey | "clouds";
  label: string;
  /** 0..1, 1 = no problem. null = no data. */
  value: number | null;
  word: "good" | "ok" | "poor" | "no data";
  isMainLimit: boolean;
};

const FACTOR_LABELS: Record<FactorKey | "clouds", string> = {
  clouds: "Clouds",
  moon: "Moonlight",
  transparency: "Haze / dust",
  seeing: "Steadiness",
  dew: "Dew",
  darkness: "Darkness",
};

function word(v: number | null): FactorRow["word"] {
  if (v == null) return "no data";
  if (v >= 0.85) return "good";
  if (v >= 0.6) return "ok";
  return "poor";
}

/** One row per thing that affects the night, worst one marked as the main limit. */
export function factorRows(f: Forecast): FactorRow[] {
  const hours = focusHours(f);
  const values: { key: FactorRow["key"]; value: number | null }[] = [
    { key: "clouds", value: mean(hours.map((h) => h.p_usable)) },
    ...(["moon", "transparency", "seeing", "dew", "darkness"] as const).map(
      (key) => ({
        key,
        value: mean(hours.map((h) => h.factors[key])),
      }),
    ),
  ];
  const rows: FactorRow[] = values.map((r) => ({
    ...r,
    label: FACTOR_LABELS[r.key],
    word: word(r.value),
    isMainLimit: false,
  }));

  const worst = rows
    .filter((r) => r.value != null)
    .reduce<FactorRow | null>(
      (w, r) => (w == null || r.value! < w.value! ? r : w),
      null,
    );
  if (worst && worst.value! < 0.85) worst.isMainLimit = true;
  return rows;
}

/** How much the weather models agree, as a plain word. */
export function confidence(f: Forecast): "high" | "medium" | "low" | "unknown" {
  const spread = mean(focusHours(f).map((h) => h.inputs.models_disagree_pct));
  if (spread == null) return "unknown";
  return spread < 15 ? "high" : spread < 30 ? "medium" : "low";
}

/** First specific reason the API gave for the focus hours, e.g. "Moon 68% lit, 35° up". */
export function limitingText(f: Forecast): string | null {
  return focusHours(f).find((h) => h.limiting_text)?.limiting_text ?? null;
}

export type TimelineItem = {
  time: string;
  label: string;
  icon: "sunset" | "dark" | "moonrise" | "moonset" | "dawn" | "sunrise";
};

/** Night events in time order, only those that happen during this night. */
export function timeline(f: Forecast): TimelineItem[] {
  const e = f.events;
  const items: (TimelineItem | null)[] = [
    e.sunset ? { time: e.sunset, label: "Sunset", icon: "sunset" } : null,
    e.dark_start
      ? { time: e.dark_start, label: "Dark sky starts", icon: "dark" }
      : null,
    e.moonrise
      ? { time: e.moonrise, label: "Moonrise", icon: "moonrise" }
      : null,
    e.moonset ? { time: e.moonset, label: "Moonset", icon: "moonset" } : null,
    e.dark_end
      ? { time: e.dark_end, label: "Dark sky ends", icon: "dawn" }
      : null,
    e.sunrise ? { time: e.sunrise, label: "Sunrise", icon: "sunrise" } : null,
  ];
  const start = e.sunset ? Date.parse(e.sunset) : -Infinity;
  const end = e.sunrise ? Date.parse(e.sunrise) : Infinity;
  return items
    .filter((i): i is TimelineItem => i != null)
    .filter((i) => {
      const t = Date.parse(i.time);
      return t >= start && t <= end;
    })
    .sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
}

/** Night events (sunset, Moon, darkness...) that happen during the hour starting at `hourIso`. */
export function eventsInHour(f: Forecast, hourIso: string): TimelineItem[] {
  const t0 = Date.parse(hourIso);
  return timeline(f).filter((e) => {
    const t = Date.parse(e.time);
    return t >= t0 && t < t0 + 3_600_000;
  });
}

/** Aerosol optical depth as a plain word (0.1 is very clean air, 0.5+ is hazy or dusty). */
export function hazeWord(aod: number | null): string | null {
  if (aod == null) return null;
  return aod < 0.15 ? "Low" : aod < 0.4 ? "Moderate" : "High";
}
