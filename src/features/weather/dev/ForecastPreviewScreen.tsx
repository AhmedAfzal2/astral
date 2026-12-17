import { useState } from "react";

import type { SelectedTarget } from "@/shared/selected-target";

import { WEATHER_CONFIG } from "../config";
import { toSelected } from "../targets/catalog/toSelected";
import type { NightForecast } from "../api";
import { upcomingNights } from "../tonight/nights";
import { TonightView } from "../tonight/TonightView";
import { makeSampleForecast } from "./sampleForecast";

/** DEV ONLY: the Weather tab with sample data, no weather API needed. */
export function ForecastPreviewScreen() {
  const { latitude, longitude, elevation } = WEATHER_CONFIG.fallbackPlace;
  // Local only, so trying things here doesn't change your real target.
  const [target, setTarget] = useState<SelectedTarget | null>(null);
  const now = new Date();
  const nights = upcomingNights(now, { latitude, longitude }, 3);
  const forecasts: NightForecast[] = nights.map((n, i) => ({
    night: n.iso,
    data: makeSampleForecast(n.iso, latitude, longitude, [0.05, 0.3, 0.6][i]),
    isLoading: false,
    isRefreshing: false,
    error: null,
    updatedAt: now.getTime() - 5 * 60_000,
    refetch: () => new Promise<void>((done) => setTimeout(done, 800)),
  }));
  return (
    <TonightView
      place={{ latitude, longitude, elevation, name: "Islamabad (sample)", accuracyM: 12, status: "gps" }}
      now={now}
      nights={nights}
      forecasts={forecasts}
      target={target}
      onPickTarget={(s) => setTarget({ ...toSelected(s.target), chosenAt: Date.now() })}
    />
  );
}
