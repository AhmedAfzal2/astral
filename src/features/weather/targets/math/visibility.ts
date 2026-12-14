import { Body, Equator, Observer } from "astronomy-engine";

import { isPlanet, type Target } from "../catalog/types";
import type { NightGrid } from "./nightGrid";
import { altAz, precessToDate, type RaDec, separation } from "./sky";

/** How a target behaves during one night at one place. Pure astronomy, no weather. */
export type TargetNight = {
  /** Altitude at every grid step (degrees), same length as grid.times. */
  alt: number[];
  /** Highest point while the sky is dark (or during the night, if it never gets fully dark). */
  peakAlt: number;
  peakTime: Date | null;
  /** Per grid step: dark enough and above `minAlt` (used to match weather hours). */
  usable: boolean[];
  /** Hours the target is above `minAlt` while the sky is dark enough for it. */
  usableHours: number;
  /** First and last moment above `minAlt` in the dark (null if never). */
  usableFrom: Date | null;
  usableTo: Date | null;
  /** Angle to the Moon at the peak time (degrees) and whether the Moon is up then. */
  moonSeparation: number | null;
  moonUpAtPeak: boolean;
  /** Never rises above the horizon at all tonight at this latitude. */
  neverRises: boolean;
};

export type VisibilityOptions = {
  /** Lowest useful altitude (degrees). 30° is a common default; mountains/buildings may need more. */
  minAlt?: number;
  /**
   * How dark the sky must be (Sun altitude, degrees). Deep-sky: −18 (astronomical darkness).
   * Planets and the Moon are bright, so −6 (end of civil twilight) is enough.
   */
  maxSunAlt?: number;
  /** Ignore the part of the night before this moment (tonight "from now on"). */
  from?: Date;
};

const PLANET_BODIES = {
  Mercury: Body.Mercury, Venus: Body.Venus, Mars: Body.Mars, Jupiter: Body.Jupiter,
  Saturn: Body.Saturn, Uranus: Body.Uranus, Neptune: Body.Neptune, Moon: Body.Moon,
} as const;

/** Position of date for each grid step (fixed for deep-sky, moving for planets). */
function positions(target: Target, grid: NightGrid): RaDec[] {
  if (isPlanet(target)) {
    const observer = new Observer(grid.latitude, grid.longitude, 0);
    return grid.times.map((t) => {
      const eq = Equator(PLANET_BODIES[target.body], t, observer, true, true);
      return { ra: eq.ra * 15, dec: eq.dec };
    });
  }
  const mid = grid.times[Math.floor(grid.times.length / 2)] ?? new Date();
  const p = precessToDate({ ra: target.ra, dec: target.dec }, mid); // once per night is plenty
  return grid.times.map(() => p);
}

export function targetNight(target: Target, grid: NightGrid, options: VisibilityOptions = {}): TargetNight {
  const minAlt = options.minAlt ?? 30;
  const maxSunAlt = options.maxSunAlt ?? (isPlanet(target) ? -6 : -18);
  const pos = positions(target, grid);
  const alt = pos.map((p, i) => altAz(p, grid.lst[i], grid.latitude).alt);

  // "Dark enough" steps; if the Sun never gets that low (summer far north), use the darkest part.
  const darkest = Math.min(...grid.sunAlt);
  const darkLimit = darkest < maxSunAlt ? maxSunAlt : darkest + 1;
  const fromMs = options.from?.getTime() ?? -Infinity;
  const dark = grid.sunAlt.map((s, i) => s <= darkLimit && grid.times[i].getTime() >= fromMs);

  let peakAlt = -90;
  let peakIndex = -1;
  let usableSteps = 0;
  const usable = alt.map(() => false);
  let first = -1;
  let last = -1;
  alt.forEach((a, i) => {
    if (!dark[i]) return;
    if (a > peakAlt) {
      peakAlt = a;
      peakIndex = i;
    }
    if (a >= minAlt) {
      usable[i] = true;
      usableSteps++;
      if (first < 0) first = i;
      last = i;
    }
  });

  const moonUpAtPeak = peakIndex >= 0 && grid.moonAlt[peakIndex] > 0;
  const isMoon = isPlanet(target) && target.body === "Moon";
  return {
    alt,
    usable,
    peakAlt,
    peakTime: peakIndex >= 0 ? grid.times[peakIndex] : null,
    usableHours: (usableSteps * grid.stepMinutes) / 60,
    usableFrom: first >= 0 ? grid.times[first] : null,
    usableTo: last >= 0 ? grid.times[last] : null,
    moonSeparation: peakIndex >= 0 && !isMoon ? separation(pos[peakIndex], grid.moon[peakIndex]) : null,
    moonUpAtPeak,
    neverRises: Math.max(...alt) < 0,
  };
}
