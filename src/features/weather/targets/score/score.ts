import type { Forecast } from "../../api/types";
import { isPlanet, type Target } from "../catalog/types";
import type { NightGrid } from "../math/nightGrid";
import { separation } from "../math/sky";
import { type TargetNight, targetNight } from "../math/visibility";

/**
 * How good a target is on one night at one place, from four things anyone can check:
 *   1. how long it is high enough in a dark sky (and how high it gets),
 *   2. how much the Moon gets in the way (depends on the kind of target),
 *   3. the chance of clear sky during those hours (from the weather forecast),
 *   4. for the "best targets" list only: how bright / well known it is.
 * Simple rules, no machine learning, so every number can be explained.
 */

export type TargetRating = "great" | "good" | "fair" | "poor" | "too_low" | "never_rises";

export type TargetScore = {
  target: Target;
  night: TargetNight;
  /** 0..100: tonight's conditions for THIS target (used for "your target"). */
  conditions: number;
  /** 0..100: conditions × appeal (used to rank the "best targets" list). */
  rank: number;
  rating: TargetRating;
  /** Chance of usable sky during the target's hours (0..1), null if no forecast covers them. */
  clearChance: number | null;
  /** How much the Moon gets in the way for this target tonight. */
  moon: "none" | "some" | "strong";
};

export type ScoreOptions = {
  /** Weather for the same night, if loaded. Without it, clouds are left out of the score. */
  forecast?: Forecast;
  /** Ignore the part of the night before this (tonight, "from now on"). */
  from?: Date;
  /** Lowest useful altitude, degrees (default 30). */
  minAlt?: number;
};

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** How much moonlight hurts each kind of target (0 = not at all, 1 = a lot). */
function moonSensitivity(t: Target): number {
  if (isPlanet(t)) return 0;
  const k = t.kind.toLowerCase();
  if (t.group === "milkyway" || t.group === "galaxy") return 1;
  if (k.includes("dark") || k.includes("reflection")) return 1;
  // Emission nebulae and remnants can be shot through narrowband filters despite the Moon.
  if (k.includes("emission") || k.includes("remnant") || k.includes("hii")) return 0.6;
  if (k.includes("planetary")) return 0.5;
  if (k.includes("globular")) return 0.5;
  if (t.group === "cluster") return 0.35;
  return 0.8;
}

/** Brighter, better-known targets rank higher in "best targets" (not in your own target's rating). */
function appeal(t: Target): number {
  if (isPlanet(t)) {
    return { Jupiter: 1, Saturn: 1, Moon: 0.95, Mars: 0.85, Venus: 0.7, Mercury: 0.5, Uranus: 0.5, Neptune: 0.45 }[t.body];
  }
  if (t.group === "milkyway") return 1;
  const bright = t.mag == null ? 0.7 : clamp(0.5 + (0.5 * (11 - t.mag)) / 7, 0.5, 1);
  // Messier or Caldwell objects, and objects with a common name, are the well-known ones.
  const famous = t.messier != null || t.caldwell != null || t.name !== t.designation;
  // Open clusters are easy but less sought-after than nebulae and galaxies for imaging.
  const kindWeight = t.group === "cluster" && !t.kind.toLowerCase().includes("globular") ? 0.8 : 1;
  return bright * (famous ? 1 : 0.85) * kindWeight;
}

function hourIndex(forecast: Forecast): Map<number, number> {
  const m = new Map<number, number>();
  for (const h of forecast.hours) m.set(Math.floor(Date.parse(h.time) / 3_600_000), h.p_usable);
  return m;
}

export function scoreTarget(target: Target, grid: NightGrid, options: ScoreOptions = {}, hours?: Map<number, number>): TargetScore {
  const n = targetNight(target, grid, { minAlt: options.minAlt, from: options.from });
  const isMoon = isPlanet(target) && target.body === "Moon";

  // 1. Height and time in a dark sky.
  const hoursTerm = clamp(n.usableHours / 3);
  const altTerm = 0.6 + 0.4 * clamp((n.peakAlt - 30) / 40);
  const visibility = hoursTerm * altTerm;

  // 2. Moon: share of the usable time it is up, how lit it is, how close to the target.
  let moonUp = 0;
  let steps = 0;
  const cloudChances: number[] = [];
  const byHour = hours ?? (options.forecast ? hourIndex(options.forecast) : null);
  n.usable.forEach((ok, i) => {
    if (!ok) return;
    steps++;
    if (grid.moonAlt[i] > 0) moonUp++;
    const p = byHour?.get(Math.floor(grid.times[i].getTime() / 3_600_000));
    if (p != null) cloudChances.push(p);
  });
  const upShare = steps ? moonUp / steps : 0;
  const sep = n.moonSeparation ?? 180;
  const closeness = clamp(1 - (sep - 15) / 150, 0.3, 1);
  const moonHit = isMoon ? 0 : moonSensitivity(target) * grid.moonIllumination * upShare * closeness;
  const moonTerm = clamp(1 - moonHit, 0.1);

  // 3. Clouds: average chance of usable sky over the target's hours.
  const clearChance = cloudChances.length >= Math.max(1, steps / 2)
    ? cloudChances.reduce((a, b) => a + b, 0) / cloudChances.length
    : null;
  const cloudTerm = clearChance ?? 1;

  const conditions = Math.round(100 * visibility * moonTerm * cloudTerm);
  const rank = Math.round(conditions * appeal(target));

  let rating: TargetRating;
  if (n.neverRises) rating = "never_rises";
  else if (n.usableHours <= 0) rating = "too_low";
  else rating = conditions >= 70 ? "great" : conditions >= 45 ? "good" : conditions >= 20 ? "fair" : "poor";

  return {
    target,
    night: n,
    conditions,
    rank,
    rating,
    clearChance,
    moon: moonHit < 0.1 ? "none" : moonHit < 0.35 ? "some" : "strong",
  };
}

/** Scores many targets against one night (fast: ~400 targets in a few ms). */
export function scoreTargets(targets: readonly Target[], grid: NightGrid, options: ScoreOptions = {}): TargetScore[] {
  const hours = options.forecast ? hourIndex(options.forecast) : undefined;
  return targets.map((t) => scoreTarget(t, grid, options, hours));
}

/**
 * For short "best" lists: drops repeats, i.e. targets with the same display name or lying
 * within 1.5° of a target already kept (e.g. the Sword clusters next to the Orion Nebula).
 * Keeps the first, so sort before calling.
 */
export function uniqueByName(scores: TargetScore[]): TargetScore[] {
  const names = new Set<string>();
  const kept: { ra: number; dec: number }[] = [];
  return scores.filter(({ target: t }) => {
    const key = t.name.toLowerCase();
    if (names.has(key)) return false;
    if (!isPlanet(t)) {
      if (kept.some((k) => separation(k, t) < 1.5)) return false;
      kept.push({ ra: t.ra, dec: t.dec });
    }
    names.add(key);
    return true;
  });
}
