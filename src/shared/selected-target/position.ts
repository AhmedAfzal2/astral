import { Body, Equator, Observer } from "astronomy-engine";

import type { SelectedTarget } from "./types";

const BODIES = {
  Mercury: Body.Mercury, Venus: Body.Venus, Mars: Body.Mars, Jupiter: Body.Jupiter,
  Saturn: Body.Saturn, Uranus: Body.Uranus, Neptune: Body.Neptune, Moon: Body.Moon,
} as const;

/**
 * Where the target is on the sky at `date`, as J2000 RA/Dec in DEGREES (the same frame as
 * star catalogues). Deep-sky targets are fixed; planets and the Moon are calculated.
 * Pass the observer's place for the Moon (it shifts up to ~1° with where you stand);
 * without it the Earth's centre is used.
 */
export function targetPosition(
  target: SelectedTarget,
  date: Date = new Date(),
  place?: { latitude: number; longitude: number; elevation?: number },
): { ra: number; dec: number } | null {
  if (target.ra != null && target.dec != null) return { ra: target.ra, dec: target.dec };
  if (!target.body) return null;
  const observer = new Observer(place?.latitude ?? 0, place?.longitude ?? 0, place?.elevation ?? 0);
  // ofdate = false → J2000; aberration on, as seen from Earth.
  const eq = Equator(BODIES[target.body], date, observer, false, true);
  return { ra: eq.ra * 15, dec: eq.dec };
}
