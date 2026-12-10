import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { ScrollView, View } from "react-native";

import { AppText, Card } from "@/shared/ui";

import type { NightForecast } from "../api";
import type { WeatherPlace } from "../location/useWeatherPlace";
import { SkyHeader } from "../sky";
import { ForecastStatus } from "./components/ForecastStatus";
import { HeaderGreeting } from "./components/HeaderGreeting";
import { HourDetail } from "./components/HourDetail";
import { HourGraph } from "./components/HourGraph";
import { NightPicker } from "./components/NightPicker";
import { Prediction } from "./components/Prediction";
import { WhyPanel } from "./components/WhyPanel";
import { VERDICT_STYLE } from "./forecastView";
import type { NightRef } from "./nights";

export type TonightViewProps = {
  place: WeatherPlace;
  now: Date;
  nights: NightRef[];
  forecasts: NightForecast[];
  /** Fixed time for the sky drawing (dev preview); normally omitted. */
  skyDate?: Date;
};

/**
 * Weather tab layout. Only shows what it's given (no loading or GPS inside),
 * so the same view runs with live data or with sample data in the dev preview.
 */
export function TonightView({
  place,
  now,
  nights,
  forecasts,
  skyDate,
}: TonightViewProps) {
  const [selectedNight, setSelectedNight] = useState(0);
  const [selectedHour, setSelectedHour] = useState<string | null>(null);

  const current = forecasts[selectedNight];
  const forecast = current?.data;
  const hour = forecast?.hours.find((h) => h.time === selectedHour) ?? null;
  const waiting = place.status === "locating" || !!current?.isLoading;

  const selectNight = (i: number) => {
    setSelectedNight(i);
    setSelectedHour(null);
  };

  return (
    <View className="flex-1 bg-char">
      <StatusBar style="light" />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="pb-10"
      >
        <SkyHeader
          latitude={place.latitude}
          longitude={place.longitude}
          elevation={place.elevation}
          height={370}
          date={skyDate}
        >
          <HeaderGreeting
            place={place}
            now={now}
            onRefresh={current?.refetch}
            refreshing={current?.isRefreshing}
          />
          <Prediction
            forecast={forecast}
            loading={waiting}
            message={current?.error?.message ?? null}
          />
        </SkyHeader>

        <View className="-mt-7 gap-3 rounded-t-[28px] bg-char px-4 pt-4">
          <NightPicker
            nights={nights}
            selected={selectedNight}
            onSelect={selectNight}
            dotColors={forecasts.map((f) =>
              f.data ? VERDICT_STYLE[f.data.summary.verdict].color : undefined,
            )}
          />

          {forecast && (
            <>
              {selectedNight > 0 && (
                <AppText variant="caption" tone="faint" className="px-1">
                  Further ahead, so less certain than tonight.
                </AppText>
              )}
              <Card>
                <View className="flex-row items-baseline justify-between">
                  <AppText variant="title">Hour by hour</AppText>
                  <AppText variant="caption" tone="faint">
                    % chance of usable sky
                  </AppText>
                </View>
                <HourGraph
                  forecast={forecast}
                  selected={selectedHour}
                  onSelect={setSelectedHour}
                />
                {hour && (
                  <HourDetail
                    forecast={forecast}
                    hour={hour}
                    onClose={() => setSelectedHour(null)}
                  />
                )}
                <WhyPanel forecast={forecast} />
              </Card>

              <Card>
                <AppText variant="caption" tone="faint">
                  Your target
                </AppText>
                <AppText variant="title" className="mt-1">
                  Choose a target
                </AppText>
                <AppText variant="caption" tone="faint" className="mt-1">
                  Target picking arrives in step 4.
                </AppText>
              </Card>
            </>
          )}

          {current && (
            <ForecastStatus
              updatedAt={current.updatedAt}
              refreshing={current.isRefreshing}
              error={current.error}
              now={now.getTime()}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
}
