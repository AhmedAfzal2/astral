import { StatusBar } from "expo-status-bar";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import type { SelectedTarget } from "@/shared/selected-target";
import { AppText, Card } from "@/shared/ui";

import type { NightForecast } from "../api";
import type { WeatherPlace } from "../location/useWeatherPlace";
import { SkyHeader } from "../sky";
import { ALL_TARGETS, fromSelected, getTarget } from "../targets/catalog";
import { type TargetScore, uniqueByName, useTargetScores } from "../targets/score";
import { BestTargetsCard } from "./components/BestTargetsCard";
import { YourTargetCard } from "./components/YourTargetCard";
import { ForecastStatus } from "./components/ForecastStatus";
import { HeaderGreeting } from "./components/HeaderGreeting";
import { HourDetail } from "./components/HourDetail";
import { HourGraph } from "./components/HourGraph";
import { NightPicker } from "./components/NightPicker";
import { Prediction } from "./components/Prediction";
import { WhyPanel } from "./components/WhyPanel";
import { liveNight, VERDICT_STYLE } from "./forecastView";
import { nightLabel, type NightRef } from "./nights";

export type TonightViewProps = {
  place: WeatherPlace;
  now: Date;
  nights: NightRef[];
  forecasts: NightForecast[];
  /** Fixed time for the sky drawing (dev preview); normally omitted. */
  skyDate?: Date;
  /** Refresh button; default: refresh the shown night quietly. */
  onRefresh?: () => void;
  /** Opens the place picker (tap on the location). */
  onChoosePlace?: () => void;
  /** The app-wide chosen target (shared/target), or null. */
  target?: SelectedTarget | null;
  /** Opens the target chooser for this night. */
  onChooseTarget?: (night: string) => void;
  /** A target was tapped in "Best targets". */
  onPickTarget?: (score: TargetScore) => void;
};

/** Cards glide to their new size instead of jumping (night switch, new target...). */
const SMOOTH = LinearTransition.duration(280);

/** How many targets "Best targets" shows. */
const BEST_COUNT = 5;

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
  onChoosePlace,
  onRefresh,
  target = null,
  onChooseTarget,
  onPickTarget,
}: TonightViewProps) {
  const [selectedNight, setSelectedNight] = useState(0);
  const [selectedHour, setSelectedHour] = useState<string | null>(null);

  const current = forecasts[selectedNight];
  // Tonight shows only what's still ahead: past hours hidden, best window from now on.
  const live = current?.data ? liveNight(current.data, selectedNight === 0, now) : null;
  const forecast = live?.forecast;
  const tonightVerdict = forecasts[0]?.data ? liveNight(forecasts[0].data, true, now).forecast.summary.verdict : undefined;
  const hour = forecast?.hours.find((h) => h.time === selectedHour) ?? null;
  const waiting = place.status === "locating" || !!current?.isLoading;

  // Targets: pure astronomy (works offline), plus clouds when the forecast is loaded.
  const night = nights[selectedNight];
  const nightName = selectedNight === 0 ? "tonight" : nightLabel(night);
  // Your target is usually bundled. One picked from the online catalogue is added to the list
  // from its saved copy, so it is still rated offline.
  const pool = useMemo(() => {
    const extra = target && !getTarget(target.id) ? fromSelected(target) : null;
    return extra ? [...ALL_TARGETS, extra] : ALL_TARGETS;
  }, [target]);
  const scores = useTargetScores(
    { night: night.iso, latitude: place.latitude, longitude: place.longitude, elevation: place.elevation },
    current?.data,
    selectedNight === 0 ? now : undefined,
    pool,
  );
  const best = useMemo(() => uniqueByName(scores).slice(0, BEST_COUNT), [scores]);
  const mine = target ? (scores.find((s) => s.target.id === target.id) ?? null) : null;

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
            onRefresh={onRefresh ?? (current ? () => void current.refetch().catch(() => {}) : undefined)}
            refreshing={current?.isRefreshing}
            onChoosePlace={onChoosePlace}
          />
          {/* Re-keyed per night so the headline cross-fades instead of snapping. */}
          <Animated.View key={night.iso} entering={FadeIn.duration(300)}>
            <Prediction
              forecast={forecast}
              loading={waiting}
              message={current?.error?.message ?? null}
              over={live?.over}
            />
          </Animated.View>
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
            <Animated.View layout={SMOOTH}>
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
            </Animated.View>
          )}

          {place.status !== "locating" && (
            <Animated.View layout={SMOOTH} className="gap-3">
              {/* Fades in when the target changes, instead of popping. */}
              <Animated.View key={target?.id ?? "none"} entering={FadeIn.duration(280)}>
                <YourTargetCard
                  target={target}
                  score={mine}
                  nightName={nightName}
                  onChoose={onChooseTarget && (() => onChooseTarget(night.iso))}
                />
              </Animated.View>
              {onPickTarget && (
                <BestTargetsCard
                  scores={best}
                  selectedId={target?.id ?? null}
                  nightName={nightName}
                  hasForecast={!!current?.data}
                  onPick={onPickTarget}
                  onSeeAll={onChooseTarget && (() => onChooseTarget(night.iso))}
                />
              )}
            </Animated.View>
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
