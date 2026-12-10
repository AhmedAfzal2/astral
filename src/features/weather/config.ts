/** Weather module settings. Change values here, not inside components. */
export const WEATHER_CONFIG = {
  /**
   * Used only when the phone can't give a location (permission denied, no fix).
   * The UI labels it as a default so the user knows to change it.
   */
  fallbackPlace: { latitude: 33.6844, longitude: 73.0479, elevation: 540, name: "Islamabad" },
  /** How often the sky header recalculates the Sun and Moon. */
  skyRefreshMs: 60_000,
  /** Tonight plus this many nights ahead (matches the weather API's max_nights_ahead). */
  nightsAhead: 2,
} as const;
