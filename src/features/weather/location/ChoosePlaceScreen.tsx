import { useRouter } from "expo-router";
import { History, LocateFixed, MapPin, Search, X } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import { coords } from "../tonight/format";
import { nameForCoordinates, parseCoordinates, usePlaceSearch } from "./geocode";
import { type SavedPlace, samePlace, usePlaceStore } from "./placeStore";

/**
 * Pick the place the forecast is for: the phone's own location (default), a searched town
 * or area anywhere in the world, typed coordinates (for dark sites with no name), or a
 * recent place.
 */
export function ChoosePlaceScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const { chosen, recent, choose, followPhone, renameChosen, forget } = usePlaceStore();
  const search = usePlaceSearch(query);

  const typed = parseCoordinates(query);
  const searching = query.trim().length >= 2 && !typed;

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const pick = (place: SavedPlace) => {
    choose(place);
    close();
  };

  const pickCoordinates = ({ latitude, longitude }: { latitude: number; longitude: number }) => {
    pick({ name: coords(latitude, longitude), detail: null, latitude, longitude, elevation: null });
    // Give it a real name in the background if the phone can find one.
    void nameForCoordinates(latitude, longitude).then((n) => n && renameChosen(latitude, longitude, n.name, n.detail));
  };

  const pickPhone = () => {
    followPhone();
    close();
  };

  let rows: SavedPlace[] = [];
  if (searching) rows = search.data ?? [];
  else if (!typed) rows = recent;

  return (
    <View className="flex-1 bg-char" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center justify-between px-4 pb-2">
        <AppText variant="heading">Choose a place</AppText>
        <Pressable
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={12}
          className="h-11 w-11 items-center justify-center rounded-full active:opacity-60"
          style={{ backgroundColor: withAlpha(palette.cream, 0.08) }}
        >
          <X size={22} color={palette.cream} />
        </Pressable>
      </View>

      <View className="mx-4 flex-row items-center gap-3 rounded-2xl bg-ink px-4">
        <Search size={20} color={withAlpha(palette.cream, 0.6)} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
          placeholder="Town, area or coordinates"
          placeholderTextColor={withAlpha(palette.cream, 0.45)}
          className="min-h-14 flex-1 text-[17px] text-cream"
          accessibilityLabel="Search for a place"
        />
        {query.length > 0 && (
          <Pressable onPress={() => setQuery("")} accessibilityLabel="Clear search" hitSlop={10}>
            <X size={18} color={withAlpha(palette.cream, 0.6)} />
          </Pressable>
        )}
      </View>

      <FlatList
        data={rows}
        keyExtractor={(p) => `${p.latitude},${p.longitude}`}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View className="gap-1">
            <Row
              icon={<LocateFixed size={22} color={palette.cream} />}
              title="My current location"
              detail="Follows your phone (default)"
              selected={chosen == null}
              onPress={pickPhone}
            />
            {typed && (
              <Row
                icon={<MapPin size={22} color={palette.cream} />}
                title={coords(typed.latitude, typed.longitude)}
                detail="Use these coordinates"
                onPress={() => pickCoordinates(typed)}
              />
            )}
            {searching && search.isFetching && !search.data && (
              <View className="items-center py-6">
                <ActivityIndicator color={palette.cream} />
              </View>
            )}
            {searching && search.error && (
              <AppText variant="caption" tone="muted" className="px-1 py-3">
                Can&apos;t search right now (no internet?). You can still type coordinates, e.g. 35.42, 74.59.
              </AppText>
            )}
            {searching && search.data?.length === 0 && (
              <AppText variant="caption" tone="muted" className="px-1 py-3">
                No places found. Try a nearby town, or type coordinates, e.g. 35.42, 74.59.
              </AppText>
            )}
            {!searching && !typed && recent.length > 0 && (
              <AppText variant="overline" tone="faint" className="mt-4 px-1 pb-1">
                Recent
              </AppText>
            )}
          </View>
        }
        renderItem={({ item }) => (
          <Row
            icon={
              searching ? (
                <MapPin size={22} color={withAlpha(palette.cream, 0.8)} />
              ) : (
                <History size={22} color={withAlpha(palette.cream, 0.8)} />
              )
            }
            title={item.name}
            detail={[item.detail, item.elevation != null ? `${Math.round(item.elevation)} m` : null]
              .filter(Boolean)
              .join(" · ")}
            selected={chosen != null && samePlace(chosen, item)}
            onPress={() => pick(item)}
            onLongPress={searching ? undefined : () => forget(item)}
          />
        )}
        ListFooterComponent={
          <AppText variant="small" tone="faint" className="mt-6 px-1">
            Tip: for a dark site with no name, type its coordinates, e.g. 35.42, 74.59.
            {"\n"}Place search: Open-Meteo, GeoNames (CC BY 4.0).
            {recent.length > 0 && !searching ? "\nPress and hold a recent place to remove it." : ""}
          </AppText>
        }
      />
    </View>
  );
}

type RowProps = {
  icon: ReactNode;
  title: string;
  detail?: string | null;
  selected?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

function Row({ icon, title, detail, selected = false, onPress, onLongPress }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={detail ? `${title}, ${detail}` : title}
      className="min-h-16 flex-row items-center gap-4 rounded-2xl px-3 py-2 active:opacity-60"
      style={{ backgroundColor: selected ? withAlpha(palette.cream, 0.1) : "transparent" }}
    >
      {icon}
      <View className="flex-1">
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
        {!!detail && (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {detail}
          </AppText>
        )}
      </View>
    </Pressable>
  );
}
