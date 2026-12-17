import Constants from "expo-constants";

function getDevelopmentApiBaseUrl(): string | undefined {
  if (!__DEV__) return undefined;

  const hostUri = Constants.expoConfig?.hostUri;
  if (!hostUri) return undefined;
  const match = hostUri.match(
    /^(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}):\d+$/,
  );
  return match ? `http://${match[1]}:8000` : undefined;
}

/** Weather module settings. Change values here, not inside components. */
export const WEATHER_CONFIG = {
  /**
   * During LAN development, use the same host as Expo's dev server. Otherwise, use
   * EXPO_PUBLIC_WEATHER_API_URL from `.env.local` (required outside LAN development).
   */
  apiBaseUrl: (
    getDevelopmentApiBaseUrl() ??
    process.env.EXPO_PUBLIC_WEATHER_API_URL ??
    ""
  ).replace(/\/+$/, ""),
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
  fallbackPlace: {
    latitude: 33.6844,
    longitude: 73.0479,
    elevation: 540,
    name: "Islamabad",
  },
  /** How often the sky header recalculates the Sun and Moon. */
  skyRefreshMs: 60_000,
  /** Tonight plus this many nights ahead (must match the API's WEATHER_API_MAX_NIGHTS_AHEAD). */
  nightsAhead: 2,
  /**
   * The Sun is "dark enough" below this altitude (must match the API's dark_sun_alt_deg).
   * Once it climbs back above it in the morning, "Tonight" moves on to the coming night.
   */
  darkSunAltDeg: -12,
} as const;
