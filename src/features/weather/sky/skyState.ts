import { Body, Equator, Horizon, Illumination, MoonPhase, Observer } from "astronomy-engine";

/** Where the Sun and Moon are for one place and moment. Exact (astronomy-engine), no network. */
export type SkyState = {
  sunAlt: number; // degrees above the horizon (negative = below)
  sunAz: number; // degrees from north, clockwise
  moonAlt: number;
  moonAz: number;
  /** 0 = new moon, 1 = full moon. */
  moonFraction: number;
  /** True from new moon to full moon. */
  moonWaxing: boolean;
};

function horizontal(body: Body, date: Date, observer: Observer) {
  const eq = Equator(body, date, observer, true, true);
  const hor = Horizon(date, observer, eq.ra, eq.dec, "normal");
  return { alt: hor.altitude, az: hor.azimuth };
}

export function computeSkyState(
  date: Date,
  latitude: number,
  longitude: number,
  elevation = 0,
): SkyState {
  const observer = new Observer(latitude, longitude, elevation);
  const sun = horizontal(Body.Sun, date, observer);
  const moon = horizontal(Body.Moon, date, observer);
  return {
    sunAlt: sun.alt,
    sunAz: sun.az,
    moonAlt: moon.alt,
    moonAz: moon.az,
    moonFraction: Illumination(Body.Moon, date).phase_fraction,
    moonWaxing: MoonPhase(date) < 180,
  };
}
