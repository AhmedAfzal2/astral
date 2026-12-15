import { useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeft, History, LocateFixed, MapPin, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { dismissKeyboard } from "@/shared/hooks/dismissKeyboard";
import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import { coords } from "../tonight/format";
import {
  nameForCoordinates,
  newSessionToken,
  parseCoordinates,
  placeCredit,
  type PlaceSearchError,
  type PlaceSuggestion,
  resolvePlace,
  usePlaceSearch,
} from "./geocode";
import { type SavedPlace, samePlace, usePlaceStore } from "./placeStore";

/** Route params (strings): lat, lon = where results should be nearest to. */
type Params = { lat?: string; lon?: string };

type Row =
  | { kind: "suggestion"; s: PlaceSuggestion }
  | { kind: "recent"; p: SavedPlace };

/**
 * Pick the place the forecast is for, like searching in Google Maps: suggestions appear as
 * you type (nearest first), tap one to use it. Also: your current location (default),
 * recent places, and typed coordinates for dark sites with no name.
 */
export function ChoosePlaceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<Params>();
  const near =
    params.lat && params.lon ? { latitude: Number(params.lat), longitude: Number(params.lon) } : null;

  const [query, setQuery] = useState("");
  const [session, setSession] = useState(newSessionToken);
  const [opening, setOpening] = useState<string | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const { chosen, recent, choose, followPhone, renameChosen, forget } = usePlaceStore();
  const search = usePlaceSearch(query, near, session);

  const typed = parseCoordinates(query);
  const searching = query.trim().length >= 2 && !typed;
  const error = search.error as PlaceSearchError | null;

  // Keyboard away first, so the Weather tab doesn't jump as this screen slides off.
  const close = async () => {
    await dismissKeyboard();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const pick = (place: SavedPlace) => {
    choose(place);
    void close();
  };

  const pickSuggestion = async (s: PlaceSuggestion) => {
    setOpening(s.id);
    setPickError(null);
    try {
      const p = await resolvePlace(s, session);
      pick({ name: s.name, detail: s.detail ?? p.detail, latitude: p.lat, longitude: p.lon, elevation: null });
    } catch (e) {
      setPickError((e as Error).message);
      setSession(newSessionToken()); // the old session ended with that call
    } finally {
      setOpening(null);
    }
  };

  const pickCoordinates = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
    pick({ name: coords(latitude, longitude), detail: null, latitude, longitude, elevation: null });
    // Give it a readable name in the background if the phone can find one.
    void nameForCoordinates(latitude, longitude).then((n) => n && renameChosen(latitude, longitude, n.name, n.detail));
  };

  const pickPhone = () => {
    followPhone();
    void close();
  };

  let rows: Row[] = [];
  const found = search.data?.suggestions;
  if (searching) rows = (found ?? []).map((s) => ({ kind: "suggestion", s }));
  else if (!typed) rows = recent.map((p) => ({ kind: "recent", p }));

  return (
    <View className="flex-1 bg-char" style={{ paddingTop: insets.top + 8 }}>
      {/* Search bar: back arrow, text, clear. Like Google Maps. */}
      <View className="mx-3 flex-row items-center gap-1 rounded-full bg-ink pl-1 pr-3">
        <Pressable
          onPress={() => void close()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={6}
          className="h-12 w-12 items-center justify-center rounded-full active:opacity-60"
        >
          <ArrowLeft size={22} color={palette.cream} />
        </Pressable>
        <TextInput
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            setPickError(null);
          }}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          placeholder="Search for a place"
          placeholderTextColor={withAlpha(palette.cream, 0.5)}
          className="min-h-14 flex-1 text-[17px] text-cream"
          accessibilityLabel="Search for a place"
        />
        {search.isFetching && searching ? (
          <ActivityIndicator size="small" color={withAlpha(palette.cream, 0.7)} />
        ) : query.length > 0 ? (
          <Pressable onPress={() => setQuery("")} accessibilityLabel="Clear search" hitSlop={10}>
            <X size={20} color={withAlpha(palette.cream, 0.7)} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(r) => (r.kind === "suggestion" ? r.s.id : `${r.p.latitude},${r.p.longitude}`)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: 8, paddingTop: 8, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View>
            {!searching && (
              <ResultRow
                icon={<LocateFixed size={22} color={palette.cream} />}
                title="Your location"
                detail="Follows your phone (default)"
                selected={chosen == null}
                onPress={pickPhone}
              />
            )}
            {typed && (
              <ResultRow
                icon={<MapPin size={22} color={palette.cream} />}
                title={coords(typed.latitude, typed.longitude)}
                detail="Use these coordinates"
                onPress={() => pickCoordinates(typed)}
              />
            )}
            {pickError && <Note>{pickError}</Note>}
            {searching && error && (
              <Note>
                {error.kind === "offline" ? `${error.message} You can still type coordinates, e.g. 35.42, 74.59.` : error.message}
              </Note>
            )}
            {searching && !error && found?.length === 0 && !search.isFetching && (
              <Note>No places found. Check the spelling, try a nearby town, or type coordinates (35.42, 74.59).</Note>
            )}
            {!searching && !typed && recent.length > 0 && (
              <AppText variant="overline" tone="faint" className="mt-4 px-3 pb-1">
                Recent
              </AppText>
            )}
          </View>
        }
        renderItem={({ item }) =>
          item.kind === "suggestion" ? (
            <ResultRow
              icon={<MapPin size={22} color={withAlpha(palette.cream, 0.85)} />}
              title={item.s.name}
              highlight={query.trim()}
              detail={item.s.detail}
              busy={opening === item.s.id}
              onPress={() => void pickSuggestion(item.s)}
            />
          ) : (
            <ResultRow
              icon={<History size={22} color={withAlpha(palette.cream, 0.85)} />}
              title={item.p.name}
              detail={item.p.detail}
              selected={chosen != null && samePlace(chosen, item.p)}
              onPress={() => pick(item.p)}
              onLongPress={() => forget(item.p)}
            />
          )
        }
        ListFooterComponent={
          <AppText variant="small" tone="faint" className="mt-6 px-3">
            {searching && found?.length ? `${placeCredit(search.data?.provider)}\n` : ""}
            Tip: for a dark site with no name, type its coordinates, e.g. 35.42, 74.59.
            {!searching && recent.length > 0 ? "\nPress and hold a recent place to remove it." : ""}
          </AppText>
        }
      />
    </View>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <AppText variant="caption" tone="muted" className="px-3 py-3">
      {children}
    </AppText>
  );
}

type RowProps = {
  icon: ReactNode;
  title: string;
  detail?: string | null;
  /** Part of the title to show in bold (what was typed), like Google. */
  highlight?: string;
  selected?: boolean;
  busy?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

function ResultRow({ icon, title, detail, highlight, selected = false, busy = false, onPress, onLongPress }: RowProps) {
  const i = highlight ? title.toLowerCase().indexOf(highlight.toLowerCase()) : -1;
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ selected, busy }}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      className="min-h-16 flex-row items-center gap-4 rounded-2xl px-3 py-2 active:opacity-60"
      style={{ backgroundColor: selected ? withAlpha(palette.cream, 0.1) : "transparent" }}
    >
      <View
        className="h-10 w-10 items-center justify-center rounded-full"
        style={{ backgroundColor: withAlpha(palette.cream, 0.07) }}
      >
        {busy ? <ActivityIndicator size="small" color={palette.cream} /> : icon}
      </View>
      <View className="flex-1 border-b py-1" style={{ borderBottomColor: withAlpha(palette.cream, 0.06) }}>
        {i >= 0 && highlight ? (
          <AppText variant="body" numberOfLines={1}>
            {title.slice(0, i)}
            <AppText variant="body" className="font-bold">
              {title.slice(i, i + highlight.length)}
            </AppText>
            {title.slice(i + highlight.length)}
          </AppText>
        ) : (
          <AppText variant="body" className="font-semibold" numberOfLines={1}>
            {title}
          </AppText>
        )}
        {!!detail && (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {detail}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}
