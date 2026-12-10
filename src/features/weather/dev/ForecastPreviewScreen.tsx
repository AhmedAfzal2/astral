import { WEATHER_CONFIG } from "../config";
import type { NightForecast } from "../api";
import { upcomingNights } from "../tonight/nights";
import { TonightView } from "../tonight/TonightView";
import { makeSampleForecast } from "./sampleForecast";

/** DEV ONLY: the Weather tab with sample data, no weather API needed. */
export function ForecastPreviewScreen() {
  const { latitude, longitude, elevation } = WEATHER_CONFIG.fallbackPlace;
  const now = new Date();
  const nights = upcomingNights(now, longitude, 3);
  const forecasts: NightForecast[] = nights.map((n, i) => ({
    night: n.iso,
    data: makeSampleForecast(n.iso, latitude, longitude, [0.05, 0.3, 0.6][i]),
    isLoading: false,
    isRefreshing: false,
    error: null,
    updatedAt: now.getTime() - 5 * 60_000,
    refetch: () => {},
  }));
  return (
    <TonightView
      place={{ latitude, longitude, elevation, name: "Islamabad (sample)", accuracyM: 12, status: "gps" }}
      now={now}
      nights={nights}
      forecasts={forecasts}
    />
  );
}
