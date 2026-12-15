import { WEATHER_CONFIG } from "../config";
import type { Forecast } from "./types";

/** A failed request, with a message that can be shown to the user as is. */
export class WeatherApiError extends Error {
  constructor(
    message: string,
    readonly kind: "not-configured" | "offline" | "server" | "bad-request",
  ) {
    super(message);
    this.name = "WeatherApiError";
  }
}

export type ForecastRequest = { lat: number; lon: number; night: string };

/** GET /v1/forecast for one place and night. */
export async function fetchForecast(
  { lat, lon, night }: ForecastRequest,
  signal?: AbortSignal,
): Promise<Forecast> {
  const base = WEATHER_CONFIG.apiBaseUrl;
  if (!base) {
    throw new WeatherApiError(
      "The weather service address isn't set (EXPO_PUBLIC_WEATHER_API_URL).",
      "not-configured",
    );
  }

  const url = `${base}/v1/forecast?lat=${lat}&lon=${lon}&night=${night}`;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), WEATHER_CONFIG.requestTimeoutMs);
  const onAbort = () => timeout.abort();
  signal?.addEventListener("abort", onAbort);

  let res: Response;
  try {
    res = await fetch(url, { signal: timeout.signal, headers: { Accept: "application/json" } });
  } catch {
    throw new WeatherApiError("Can't reach the weather service.", "offline");
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }

  if (res.status === 422) {
    throw new WeatherApiError("That night is outside the forecast range.", "bad-request");
  }
  if (!res.ok) {
    throw new WeatherApiError(
      res.status === 503
        ? "Weather data providers are unreachable right now. Try again soon."
        : `Weather service error (${res.status}).`,
      "server",
    );
  }
  return (await res.json()) as Forecast;
}
