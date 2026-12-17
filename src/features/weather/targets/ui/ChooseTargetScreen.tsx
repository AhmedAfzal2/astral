import { useLocalSearchParams, useRouter } from "expo-router";
import { Search, X } from "lucide-react-native";
import { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { dismissKeyboard } from "@/shared/hooks/dismissKeyboard";
import { useDebounced } from "@/shared/hooks/useDebounced";
import { useNow } from "@/shared/hooks/useNow";
import { useSelectedTarget } from "@/shared/selected-target";
import { palette, withAlpha } from "@/shared/theme";
import { AppText, Pill } from "@/shared/ui";

import { useNightForecasts } from "../../api";
import { WEATHER_CONFIG } from "../../config";
import { nightLabel, upcomingNights } from "../../tonight/nights";
import { CATALOG_CREDIT } from "../catalog/catalog";
import { toSelected } from "../catalog/toSelected";
import type { TargetGroup } from "../catalog/types";
import { useTargetSearch } from "../catalog/useTargetSearch";
import type { TargetScore } from "../score/score";
import { useTargetScores } from "../score/useTargetScores";
import { TargetRow } from "./TargetRow";

const GROUPS: { key: TargetGroup | "all"; label: string }[] = [
  { key: "all", label: "All" },
  { key: "nebula", label: "Nebulae" },
  { key: "galaxy", label: "Galaxies" },
  { key: "cluster", label: "Clusters" },
  { key: "planet", label: "Planets" },
  { key: "milkyway", label: "Milky Way" },
  { key: "other", label: "Other" },
];

/** Route params, all strings: night (YYYY-MM-DD), lat, lon, elev. */
type Params = { night?: string; lat?: string; lon?: string; elev?: string };

/**
 * Pick "my target". Without a search, every target is listed best-first for the chosen
 * night and place (height, hours in the dark, Moon, clouds). With a search, best matches
 * first. The choice is app-wide (shared/target), so other modules see it too.
 */
export function ChooseTargetScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<Params>();
  const now = useNow(60_000);

  const latitude = Number(params.lat ?? WEATHER_CONFIG.fallbackPlace.latitude);
  const longitude = Number(params.lon ?? WEATHER_CONFIG.fallbackPlace.longitude);
  const elevation = Number(params.elev ?? 0);
  const tonight = upcomingNights(now, { latitude, longitude }, 1)[0];
  const night = params.night ?? tonight.iso;
  const isTonight = night === tonight.iso;
  const label = isTonight ? "tonight" : nightLabel({ iso: night, offset: 1 });

  // Same cache as the Weather tab, so this is instant and works offline.
  const [forecast] = useNightForecasts(latitude, longitude, [night], true);

  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<TargetGroup | "all">("all");
  const q = useDebounced(query.trim(), 150);
  // Bundled targets answer at once (offline too); the full online catalogue adds the rest.
  const search = useTargetSearch(q);
  const matches = search.results;

  const scores = useTargetScores(
    { night, latitude, longitude, elevation },
    forecast?.data,
    isTonight ? now : undefined,
    matches,
  );
  const rows = useMemo(() => {
    // Searching: keep the search order (best name match first). Browsing: best-first.
    const list = matches ? matches.map((t) => scores.find((s) => s.target === t)!).filter(Boolean) : scores;
    return group === "all" ? list : list.filter((s) => s.target.group === group);
  }, [matches, scores, group]);

  const target = useSelectedTarget((s) => s.target);
  const setTarget = useSelectedTarget((s) => s.setTarget);
  const clearTarget = useSelectedTarget((s) => s.clearTarget);

  // Keyboard away first, so the Weather tab doesn't jump as this screen slides off.
  const close = useCallback(async () => {
    await dismissKeyboard();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [router]);
  const pick = useCallback(
    (s: TargetScore) => {
      setTarget(toSelected(s.target));
      void close();
    },
    [setTarget, close],
  );

  return (
    <View className="flex-1 bg-char" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center justify-between px-4 pb-1">
        <View className="flex-1">
          <AppText variant="heading">Choose a target</AppText>
          <AppText variant="caption" tone="muted">
            Best first for {label}
          </AppText>
        </View>
        <Pressable
          onPress={() => void close()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}
          className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
          style={{ backgroundColor: withAlpha(palette.cream, 0.08) }}
        >
          <X size={22} color={palette.cream} />
        </Pressable>
      </View>

      <View className="mx-4 mt-2 flex-row items-center gap-3 rounded-2xl bg-ink px-4">
        <Search size={20} color={withAlpha(palette.cream, 0.6)} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          placeholder="Name or number, e.g. Orion, M31"
          placeholderTextColor={withAlpha(palette.cream, 0.45)}
          className="min-h-14 flex-1 text-[17px] text-cream"
          accessibilityLabel="Search targets"
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} accessibilityLabel="Clear search" hitSlop={10}>
            <X size={18} color={withAlpha(palette.cream, 0.6)} />
          </Pressable>
        )}
      </View>

      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerClassName="gap-2 px-4 py-3"
          keyboardShouldPersistTaps="handled"
        >
          {GROUPS.map((g) => (
            <Pill key={g.key} selected={group === g.key} onPress={() => setGroup(g.key)} accessibilityLabel={g.label}>
              <AppText variant="caption" tone={group === g.key ? "inverse" : "muted"} className="font-semibold">
                {g.label}
              </AppText>
            </Pill>
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(s) => s.target.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={12}
        windowSize={7}
        contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: insets.bottom + 24 }}
        renderItem={({ item }) => <TargetRow score={item} selected={item.target.id === target?.id} onPress={pick} />}
        ListHeaderComponent={
          target ? (
            <Pressable
              onPress={() => {
                clearTarget();
                void close();
              }}
              accessibilityRole="button"
              className="mx-3 mb-2 min-h-11 justify-center active:opacity-60"
            >
              <AppText variant="caption" tone="muted">
                Current: <AppText variant="caption" className="font-semibold">{target.name}</AppText> · tap to remove
              </AppText>
            </Pressable>
          ) : undefined
        }
        ListEmptyComponent={
          <AppText variant="caption" tone="muted" className="px-4 py-6">
            {search.searchingOnline
              ? "Searching the full catalogue…"
              : search.offline
                ? "Nothing found among the built-in targets. Connect to the internet to search the full catalogue."
                : "Nothing found. Try another name or number (M42, NGC 7000, Saturn)."}
          </AppText>
        }
        ListFooterComponent={
          <AppText variant="small" tone="faint" className="mt-6 px-4">
            {forecast?.data ? "Ratings include tonight's cloud forecast." : "No cloud forecast loaded, so ratings are for clear skies."}
            {q && search.offline ? "\nOffline: searching the ~400 built-in targets only." : ""}
            {"\n"}
            {CATALOG_CREDIT}
          </AppText>
        }
      />
    </View>
  );
}
