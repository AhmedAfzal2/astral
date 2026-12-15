import { Body, Equator, Horizon, Illumination, Observer, SearchAltitude, SearchRiseSet } from "astronomy-engine";

import type { Forecast, Hour } from "../api/types";

/**
 * DEV ONLY: a realistic-looking forecast built on the phone, so the Weather tab can be
 * checked without running the weather API. Sun and Moon are real; clouds are made up.
 * Shape: clouds clearing through the evening, best around midnight, haze late.
 */
export function makeSampleForecast(night: string, lat: number, lon: number, cloudiness: number): Forecast {
  const obs = new Observer(lat, lon, 0);
  const start = Date.parse(`${night}T12:00:00Z`) - (lon / 15) * 3_600_000; // local solar noon
  const first = Math.ceil(start / 3_600_000) * 3_600_000;
  const alt = (body: Body, d: Date) => {
    const eq = Equator(body, d, obs, true, true);
    return Horizon(d, obs, eq.ra, eq.dec, "normal").altitude;
  };

  const hours: Hour[] = Array.from({ length: 24 }, (_, i) => {
    const d = new Date(first + i * 3_600_000);
    const sun = alt(Body.Sun, d);
    const moon = alt(Body.Moon, d);
    const illum = Illumination(Body.Moon, d).phase_fraction;
    const dark = sun < -12;
    const usable = Math.max(0.03, Math.min(0.97, 0.15 + 0.8 * Math.sin((Math.PI * (i - 4)) / 16) - cloudiness));
    const blocked = 1 - usable;
    const moonFactor = moon > 0 ? Math.max(0.3, 1 - illum * 0.7) : 1;
    const factors = { darkness: dark ? 1 : null, moon: dark ? moonFactor : null, transparency: dark ? 0.78 : null, seeing: dark ? 0.7 : null, dew: dark ? 0.9 : null };
    const limit = dark && moonFactor < 0.9 ? "moon" : dark && i > 15 ? "transparency" : null;
    return {
      time: d.toISOString(),
      dark,
      sun_alt_deg: sun,
      moon_alt_deg: moon,
      moon_illumination: illum,
      sky: { clear: usable * 0.8, thin_high: usable * 0.2, blocked },
      p_usable: usable,
      p_window: null,
      quality: dark ? Math.round(100 * moonFactor * 0.78) : null,
      factors,
      limiting_factor: limit,
      limiting_text: limit === "moon" ? `Moon ${Math.round(illum * 100)}% lit, ${Math.round(moon)}° up` : limit ? "Hazy air" : null,
      inputs: {
        cloud_cover_by_model: { ecmwf: blocked * 100, gfs: Math.min(100, blocked * 115), icon: blocked * 90, best_match: blocked * 100 },
        cloud_cover_low: blocked * 40, cloud_cover_mid: blocked * 35, cloud_cover_high: blocked * 25,
        models_disagree_pct: 8 + cloudiness * 40,
        relative_humidity: 55 + i, temperature_c: 9 - i * 0.3, dew_point_c: 1.5, wind_kmh: 7,
        aerosol_optical_depth: 0.22, dust_ugm3: 18, seeing_arcsec: 1.6,
      },
    };
  });

  // Chance a 3-hour window starting at each hour stays usable (only where all 3 are dark),
  // then the best window, the same idea as the API.
  hours.forEach((h, i) => {
    const span = hours.slice(i, i + 3);
    if (span.length === 3 && span.every((x) => x.dark)) {
      h.p_window = Math.min(1, span.reduce((a, x) => a * x.p_usable, 1) ** (1 / 1.5));
    }
  });
  let best: Forecast["summary"]["best_window"] = null;
  for (let i = 0; i + 3 <= hours.length; i++) {
    const span = hours.slice(i, i + 3);
    const p = span[0].p_window;
    if (p == null) continue;
    const q = span.reduce((a, h) => a + (h.quality ?? 0), 0) / 3;
    if (!best || p * q > best.p_usable_window * best.quality) {
      best = { start: span[0].time, end: new Date(Date.parse(span[2].time) + 3_600_000).toISOString(), hours: 3, p_usable_window: p, quality: q };
    }
  }
  const p = best?.p_usable_window ?? 0;
  const verdict = !best ? "poor" : p >= 0.6 && best.quality >= 60 ? "go" : p >= 0.3 ? "maybe" : "poor";
  const t0 = new Date(start);
  const iso = (t: { date: Date } | null) => (t ? t.date.toISOString() : null);

  return {
    api_version: "1",
    generated_at: new Date().toISOString(),
    location: { lat, lon, elevation_m: 540 },
    night,
    summary: {
      verdict,
      headline: `Sample data: ${verdict === "go" ? "good" : verdict === "maybe" ? "possible" : "unlikely"} clear window (${Math.round(p * 100)}%).`,
      best_window: best,
      dark_hours: hours.filter((h) => h.dark).length,
      main_limit: "Moonlight",
    },
    events: {
      sunset: iso(SearchRiseSet(Body.Sun, obs, -1, t0, 1)),
      dark_start: iso(SearchAltitude(Body.Sun, obs, -1, t0, 1, -18)),
      dark_end: iso(SearchAltitude(Body.Sun, obs, +1, t0, 1, -18)),
      sunrise: iso(SearchRiseSet(Body.Sun, obs, +1, t0, 1)),
      moonrise: iso(SearchRiseSet(Body.Moon, obs, +1, t0, 1)),
      moonset: iso(SearchRiseSet(Body.Moon, obs, -1, t0, 1)),
      moon_illumination: Illumination(Body.Moon, t0).phase_fraction,
      moon_phase_deg: 0,
    },
    hours,
    model: { method: "rules", version: null, window_hours: 3, note: "Sample data made on the phone (dev preview)." },
    sources: [{ name: "sample", ok: true, detail: null }],
    credits: ["Sample data, not a real forecast"],
  };
}
