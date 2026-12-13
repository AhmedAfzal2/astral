/** Weather module settings. Change values here, not inside components. */
export const WEATHER_CONFIG = {
  /**
   * Address of services/weather-api. Set it in `.env.local` at the repo root, e.g.
   * EXPO_PUBLIC_WEATHER_API_URL=http://192.168.1.20:8000  (your laptop's Wi-Fi IP).
   */
  apiBaseUrl: (process.env.EXPO_PUBLIC_WEATHER_API_URL ?? "").replace(/\/+$/, ""),
  /** Give up on a request after this long (the API itself waits up to ~15 s for providers). */
  requestTimeoutMs: 25_000,
  /** A forecast younger than this is used as is; older ones are refreshed in the background. */
  forecastFreshMs: 30 * 60_000,
  /**
   * Coordinates are rounded to this many decimals for caching (2 = about 1 km), so tiny GPS
   * jumps don't trigger new downloads. The screen still shows the precise position.
   */
  cacheDecimals: 2,
  /**
   * Used only when the phone can't give a location (permission denied, no fix).
   * The UI labels it as a default so the user knows.
   */
  fallbackPlace: { latitude: 33.6844, longitude: 73.0479, elevation: 540, name: "Islamabad" },
  /**
   * Place search by name (Open-Meteo geocoding, data from GeoNames, CC BY 4.0).
   * Free, no key, worldwide. Credited on the place picker.
   */
  geocodingUrl: "https://geocoding-api.open-meteo.com/v1/search",
  /** How often the sky header recalculates the Sun and Moon. */
  skyRefreshMs: 60_000,
  /** Tonight plus this many nights ahead (must match the API's WEATHER_API_MAX_NIGHTS_AHEAD). */
  nightsAhead: 2,
} as const;
