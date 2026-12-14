import { useQueries } from "@tanstack/react-query";

import { WEATHER_CONFIG } from "../config";
import { fetchForecast } from "./client";
import type { Forecast } from "./types";

export type NightForecast = {
  night: string;
  data: Forecast | undefined;
  /** True only on the very first load (nothing to show yet). */
  isLoading: boolean;
  /** True while a refresh runs in the background. */
  isRefreshing: boolean;
  error: Error | null;
  /** When the shown data was downloaded (ms since 1970), 0 if never. */
  updatedAt: number;
  /** Download again; resolves when done, rejects with the error (for toasts). */
  refetch: () => Promise<void>;
};

const round = (x: number) => Number(x.toFixed(WEATHER_CONFIG.cacheDecimals));

/**
 * Forecasts for several nights at one place, loaded in parallel and cached on the phone.
 * Pass `enabled: false` while the location is still being found, to avoid a wasted download.
 */
export function useNightForecasts(
  lat: number,
  lon: number,
  nights: string[],
  enabled: boolean,
): NightForecast[] {
  const qLat = round(lat);
  const qLon = round(lon);
  const results = useQueries({
    queries: nights.map((night) => ({
      queryKey: ["weather", "forecast", qLat, qLon, night] as const,
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        fetchForecast({ lat: qLat, lon: qLon, night }, signal),
      enabled,
      staleTime: WEATHER_CONFIG.forecastFreshMs,
    })),
  });

  return results.map((r, i) => ({
    night: nights[i],
    data: r.data,
    isLoading: r.isPending && r.fetchStatus === "fetching",
    isRefreshing: r.isFetching && !r.isPending,
    error: r.error,
    updatedAt: r.dataUpdatedAt,
    refetch: () => r.refetch({ throwOnError: true }).then(() => undefined),
  }));
}
