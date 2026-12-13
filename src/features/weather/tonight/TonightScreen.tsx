import { useRouter } from "expo-router";

import { useNow } from "@/shared/hooks/useNow";

import { useNightForecasts } from "../api";
import { WEATHER_CONFIG } from "../config";
import { useWeatherPlace } from "../location/useWeatherPlace";
import { upcomingNights } from "./nights";
import { TonightView } from "./TonightView";

/** Weather tab: finds the place (chosen or the phone's own), loads 3 nights of forecasts, hands them to the view. */
export function TonightScreen() {
  const router = useRouter();
  const place = useWeatherPlace();
  const now = useNow(WEATHER_CONFIG.skyRefreshMs);
  const nights = upcomingNights(now, place.longitude, WEATHER_CONFIG.nightsAhead + 1);
  const forecasts = useNightForecasts(
    place.latitude,
    place.longitude,
    nights.map((n) => n.iso),
    place.status !== "locating",
  );

  return (
    <TonightView
      place={place}
      now={now}
      nights={nights}
      forecasts={forecasts}
      onChoosePlace={() => router.push("/choose-place")}
    />
  );
}
