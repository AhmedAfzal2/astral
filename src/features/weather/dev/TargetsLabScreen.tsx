import { useMemo, useState } from "react";
import { FlatList, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useNow } from "@/shared/hooks/useNow";
import { palette, withAlpha } from "@/shared/theme";
import { AppText, Card, Pill } from "@/shared/ui";

import { useWeatherPlace } from "../location/useWeatherPlace";
import { ALL_TARGETS, CATALOG_CREDIT, prepareNight, searchTargets, type Target, targetNight, type TargetGroup } from "../targets";
import { clock } from "../tonight/format";
import { upcomingNights } from "../tonight/nights";

const GROUPS: { key: TargetGroup | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "galaxy", label: "Galaxies" },
  { key: "nebula", label: "Nebulae" },
  { key: "cluster", label: "Clusters" },
  { key: "planet", label: "Planets" },
  { key: "milkyway", label: "Milky Way" },
];

/**
 * DEV ONLY (step 3): try the target search and see tonight's exact visibility at your
 * location. Step 4 turns this into the real target chooser with scores and weather.
 */
export function TargetsLabScreen() {
  const insets = useSafeAreaInsets();
  const place = useWeatherPlace();
  const now = useNow(60_000);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<TargetGroup | "all">("all");

  const night = upcomingNights(now, place.longitude, 1)[0].iso;
  const grid = useMemo(
    () => prepareNight(night, place.latitude, place.longitude, place.elevation),
    [night, place.latitude, place.longitude, place.elevation],
  );

  const rows = useMemo(() => {
    const pool: readonly Target[] = query.trim() ? searchTargets(query, 50) : ALL_TARGETS;
    const filtered = pool.filter((t) => group === "all" || t.group === group);
    const withNight = filtered.map((t) => ({ t, n: targetNight(t, grid) }));
    // No search: show what's up longest tonight. With a search: keep the best matches first.
    if (!query.trim()) withNight.sort((a, b) => b.n.usableHours - a.n.usableHours || b.n.peakAlt - a.n.peakAlt);
    return withNight.slice(0, 40);
  }, [query, group, grid]);

  return (
    <View className="flex-1 bg-char" style={{ paddingTop: insets.top + 8 }}>
      <View className="gap-3 px-4">
        <AppText variant="title" className="text-xl">
          Targets lab
        </AppText>
        <AppText variant="caption" tone="faint">
          Night of {night} · dark {grid.darkStart ? clock(grid.darkStart) : "–"}–{grid.darkEnd ? clock(grid.darkEnd) : "–"} ·
          Moon {Math.round(grid.moonIllumination * 100)}% lit · min altitude 30°
        </AppText>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search: M42, Orion, NGC 7000, Saturn…"
          placeholderTextColor={withAlpha(palette.cream, 0.4)}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          className="min-h-11 rounded-2xl bg-ink px-4 text-[15px] text-cream"
        />
        <View className="flex-row flex-wrap gap-2">
          {GROUPS.map((g) => (
            <Pill
              key={g.key}
              selected={group === g.key}
              onPress={() => setGroup(g.key)}
              accessibilityLabel={g.label}
              className="min-h-9 px-3"
            >
              <AppText variant="caption" tone={group === g.key ? "inverse" : "muted"} className="font-semibold">
                {g.label}
              </AppText>
            </Pill>
          ))}
        </View>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => r.t.id}
        contentContainerClassName="gap-2 p-4 pb-10"
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        renderItem={({ item: { t, n } }) => (
          <Card className="p-3">
            <View className="flex-row justify-between">
              <AppText variant="title" className="flex-1 text-sm" numberOfLines={1}>
                {t.id.toUpperCase() === t.name.toUpperCase() ? t.name : `${t.name} · ${t.id}`}
              </AppText>
              <AppText variant="caption" tone="faint">
                {t.kind}
              </AppText>
            </View>
            <AppText variant="caption" tone="muted" className="mt-1">
              {n.neverRises
                ? "Doesn't rise from here tonight"
                : n.usableHours > 0
                  ? `Above 30° for ${n.usableHours.toFixed(1)} h (${clock(n.usableFrom!)}–${clock(n.usableTo!)}) · peaks ${Math.round(n.peakAlt)}° at ${clock(n.peakTime!)}`
                  : `Stays low in the dark: highest ${Math.round(n.peakAlt)}°`}
              {n.moonSeparation != null ? ` · ${Math.round(n.moonSeparation)}° from the Moon${n.moonUpAtPeak ? "" : " (Moon down)"}` : ""}
            </AppText>
          </Card>
        )}
        ListFooterComponent={
          <AppText variant="caption" tone="faint" className="mt-2 text-center">
            {CATALOG_CREDIT}
          </AppText>
        }
      />
    </View>
  );
}
