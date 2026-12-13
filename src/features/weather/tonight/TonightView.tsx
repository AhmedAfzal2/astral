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
import { liveNight, VERDICT_STYLE } from "./forecastView";
import type { NightRef } from "./nights";

export type TonightViewProps = {
  place: WeatherPlace;
  now: Date;
  nights: NightRef[];
  forecasts: NightForecast[];
  /** Fixed time for the sky drawing (dev preview); normally omitted. */
  skyDate?: Date;
  /** Opens the place picker (tap on the location). */
  onChoosePlace?: () => void;
};

/**
 * Weather tab layout. Only shows what it's given (no loading or GPS inside),
 * so the same view runs with live data or with sample data in the dev preview.
 */
export function TonightView({ place, now, nights, forecasts, skyDate, onChoosePlace }: TonightViewProps) {
  const [selectedNight, setSelectedNight] = useState(0);
  const [selectedHour, setSelectedHour] = useState<string | null>(null);

  const current = forecasts[selectedNight];
  // Tonight shows only what's still ahead: past hours hidden, best window from now on.
  const live = current?.data ? liveNight(current.data, selectedNight === 0, now) : null;
  const forecast = live?.forecast;
  const tonightVerdict = forecasts[0]?.data ? liveNight(forecasts[0].data, true, now).forecast.summary.verdict : undefined;
  const hour = forecast?.hours.find((h) => h.time === selectedHour) ?? null;
  const waiting = place.status === "locating" || !!current?.isLoading;

  const selectNight = (i: number) => {
    setSelectedNight(i);
    setSelectedHour(null);
  };

  return (
    <View className="flex-1 bg-char">
      <StatusBar style="light" />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="pb-10">
        <SkyHeader
          latitude={place.latitude}
          longitude={place.longitude}
          elevation={place.elevation}
          height={400}
          date={skyDate}
        >
          <HeaderGreeting
            place={place}
            now={now}
            onRefresh={current?.refetch}
            refreshing={current?.isRefreshing}
            onChoosePlace={onChoosePlace}
          />
          <Prediction
            forecast={forecast}
            loading={waiting}
            message={current?.error?.message ?? null}
            over={live?.over}
          />
        </SkyHeader>

        <View className="-mt-7 gap-3 rounded-t-[28px] bg-char px-4 pt-4">
          <NightPicker
            nights={nights}
            selected={selectedNight}
            onSelect={selectNight}
            dotColors={forecasts.map((f, i) => {
              const verdict = i === 0 ? tonightVerdict : f.data?.summary.verdict;
              return verdict ? VERDICT_STYLE[verdict].color : undefined;
            })}
          />

          {forecast && (
            <>
              <Card>
                <AppText variant="title">Hour by hour</AppText>
                {/* Always one line here (different words per night), so nothing below moves
                    when switching nights. */}
                <AppText variant="caption" tone="faint" className="mt-0.5" numberOfLines={1}>
                  {selectedNight === 0 ? "Tonight, from now on" : "Further ahead, so less certain than tonight"}
                </AppText>
                <HourGraph
                  forecast={forecast}
                  selected={selectedHour}
                  onSelect={setSelectedHour}
                  now={selectedNight === 0 ? now : undefined}
                />
                {hour && <HourDetail forecast={forecast} hour={hour} onClose={() => setSelectedHour(null)} />}
                <WhyPanel forecast={forecast} />
              </Card>

              <Card>
                <AppText variant="caption" tone="faint">
                  Your target
                </AppText>
                <AppText variant="heading" className="mt-1">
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
