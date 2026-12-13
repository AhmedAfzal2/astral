import { useRouter } from "expo-router";

import { useNow } from "@/shared/hooks/useNow";
import { useSelectedTarget } from "@/shared/selected-target";
import { toast } from "@/shared/ui/toast";

import { useNightForecasts } from "../api";
import { WEATHER_CONFIG } from "../config";
import { useWeatherPlace } from "../location/useWeatherPlace";
import { toSelected } from "../targets/catalog/toSelected";
import { upcomingNights } from "./nights";
import { TonightView } from "./TonightView";

/** Weather tab: finds the place (chosen or the phone's own), loads 3 nights of forecasts, hands them to the view. */
export function TonightScreen() {
  const router = useRouter();
  const place = useWeatherPlace();
  const target = useSelectedTarget((s) => s.target);
  const setTarget = useSelectedTarget((s) => s.setTarget);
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
      onRefresh={() => {
        // All three nights, with a notification for start and finish.
        void toast
          .promise(Promise.all(forecasts.map((f) => f.refetch())), {
            loading: "Updating the forecast…",
            success: "Forecast updated",
            error: (e) => e.message || "Couldn't update the forecast",
          }, { id: "weather-refresh" })
          .catch(() => {}); // the error is already shown in the toast
      }}
      onChoosePlace={() =>
        router.push({
          pathname: "/choose-place",
          // Search results come nearest-first around here.
          params: { lat: String(place.latitude), lon: String(place.longitude) },
        })
      }
      target={target}
      onPickTarget={(score) => setTarget(toSelected(score.target))}
      onChooseTarget={(night) =>
        router.push({
          pathname: "/choose-target",
          params: {
            night,
            lat: String(place.latitude),
            lon: String(place.longitude),
            elev: String(Math.round(place.elevation)),
          },
        })
      }
    />
  );
}
