import { Body, Equator, Illumination, Observer, SearchAltitude } from "astronomy-engine";

import { localSiderealDeg, type RaDec, altAz } from "./sky";

/**
 * Everything about one night that doesn't depend on the target, worked out once:
 * time steps from sunset to sunrise, sidereal time, Sun altitude, Moon position and phase.
 * Every target is then checked against this grid cheaply.
 *
 * A night is identified like the weather API does: the date it starts, in local solar time
 * (it runs from local solar noon to the next solar noon), so it works at any longitude.
 */
export type NightGrid = {
  night: string; // YYYY-MM-DD
  latitude: number;
  longitude: number;
  times: Date[];
  lst: number[]; // local sidereal time, degrees, per step
  sunAlt: number[];
  moon: RaDec[]; // Moon position of date (topocentric), per step
  moonAlt: number[];
  moonIllumination: number; // 0..1 at mid-night
  /** Astronomical darkness (Sun below −18°); null if the Sun never gets that low. */
  darkStart: Date | null;
  darkEnd: Date | null;
  sunset: Date | null;
  sunrise: Date | null;
  stepMinutes: number;
};

const ASTRO_DARK = -18;

function solarNoon(night: string, longitude: number): Date {
  return new Date(Date.parse(`${night}T12:00:00Z`) - (longitude / 15) * 3_600_000);
}

export function prepareNight(
  night: string,
  latitude: number,
  longitude: number,
  elevation = 0,
  stepMinutes = 10,
): NightGrid {
  const observer = new Observer(latitude, longitude, elevation);
  const noon = solarNoon(night, longitude);
  const nextNoon = new Date(noon.getTime() + 86_400_000);
  const find = (dir: 1 | -1, alt: number) => {
    const t = SearchAltitude(Body.Sun, observer, dir, noon, 1, alt);
    return t && t.date < nextNoon ? t.date : null;
  };
  const sunset = find(-1, -0.833);
  const sunrise = find(+1, -0.833);
  const darkStart = find(-1, ASTRO_DARK);
  const darkEnd = find(+1, ASTRO_DARK);

  // Sample from sunset to sunrise (or the whole solar day if the Sun doesn't set/rise).
  const start = sunset ?? noon;
  const end = sunrise ?? nextNoon;
  const times: Date[] = [];
  for (let t = start.getTime(); t <= end.getTime(); t += stepMinutes * 60_000) times.push(new Date(t));

  const lst: number[] = [];
  const sunAlt: number[] = [];
  const moon: RaDec[] = [];
  const moonAlt: number[] = [];
  for (const t of times) {
    const l = localSiderealDeg(t, longitude);
    lst.push(l);
    const sun = Equator(Body.Sun, t, observer, true, true);
    sunAlt.push(altAz({ ra: sun.ra * 15, dec: sun.dec }, l, latitude).alt);
    const m = Equator(Body.Moon, t, observer, true, true);
    const mp = { ra: m.ra * 15, dec: m.dec };
    moon.push(mp);
    moonAlt.push(altAz(mp, l, latitude).alt);
  }
  const mid = times[Math.floor(times.length / 2)] ?? noon;

  return {
    night,
    latitude,
    longitude,
    times,
    lst,
    sunAlt,
    moon,
    moonAlt,
    moonIllumination: Illumination(Body.Moon, mid).phase_fraction,
    darkStart,
    darkEnd,
    sunset,
    sunrise,
    stepMinutes,
  };
}
