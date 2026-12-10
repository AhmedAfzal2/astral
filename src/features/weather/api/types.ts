/**
 * The weather API's response, mirrored from services/weather-api/src/weather_api/schemas.py
 * (API_VERSION "1"). Times are ISO strings in UTC. Keep in step with that file.
 */

export type SkyChances = { clear: number; thin_high: number; blocked: number };

export type FactorKey = "darkness" | "moon" | "transparency" | "seeing" | "dew";

/** 1 = no problem, lower = worse, null = no data. */
export type QualityFactors = Record<FactorKey, number | null>;

export type HourInputs = {
  cloud_cover_by_model: Record<string, number | null>;
  cloud_cover_low: number | null;
  cloud_cover_mid: number | null;
  cloud_cover_high: number | null;
  models_disagree_pct: number | null;
  relative_humidity: number | null;
  temperature_c: number | null;
  dew_point_c: number | null;
  wind_kmh: number | null;
  aerosol_optical_depth: number | null;
  dust_ugm3: number | null;
  seeing_arcsec: number | null;
};

export type Hour = {
  time: string;
  dark: boolean;
  sun_alt_deg: number;
  moon_alt_deg: number;
  moon_illumination: number;
  sky: SkyChances;
  p_usable: number;
  p_window: number | null;
  quality: number | null;
  factors: QualityFactors;
  limiting_factor: FactorKey | null;
  limiting_text: string | null;
  inputs: HourInputs;
};

export type Window = {
  start: string;
  end: string;
  hours: number;
  p_usable_window: number;
  quality: number;
};

export type NightEvents = {
  sunset: string | null;
  dark_start: string | null;
  dark_end: string | null;
  sunrise: string | null;
  moonrise: string | null;
  moonset: string | null;
  moon_illumination: number;
  moon_phase_deg: number;
};

export type Verdict = "go" | "maybe" | "poor" | "no_darkness";

export type Summary = {
  verdict: Verdict;
  headline: string;
  best_window: Window | null;
  dark_hours: number;
  main_limit: string | null;
};

export type ModelInfo = {
  method: "model" | "rules";
  version: string | null;
  window_hours: number;
  note: string;
};

export type Source = { name: string; ok: boolean; detail: string | null };

export type Forecast = {
  api_version: string;
  generated_at: string;
  location: { lat: number; lon: number; elevation_m: number | null };
  night: string; // YYYY-MM-DD, the date the night starts (local solar time)
  summary: Summary;
  events: NightEvents;
  hours: Hour[];
  model: ModelInfo;
  sources: Source[];
  credits: string[];
};
