import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** A place the user picked by hand (search result or typed coordinates). */
export type SavedPlace = {
  name: string;
  /** Region and country, e.g. "Gilgit-Baltistan, Pakistan", when known. */
  detail: string | null;
  latitude: number;
  longitude: number;
  /** Metres above sea level, when known. */
  elevation: number | null;
};

type PlaceState = {
  /** The place the Weather tab is about; null = follow the phone's location. */
  chosen: SavedPlace | null;
  /** Last few picked places, newest first, for one-tap reuse. */
  recent: SavedPlace[];
  choose: (place: SavedPlace) => void;
  /** Rename the chosen place (e.g. once typed coordinates get a real name). */
  renameChosen: (latitude: number, longitude: number, name: string, detail: string | null) => void;
  followPhone: () => void;
  forget: (place: SavedPlace) => void;
};

const MAX_RECENT = 6;

/** Same place if within about 100 m. */
export const samePlace = (a: SavedPlace, b: { latitude: number; longitude: number }) =>
  Math.abs(a.latitude - b.latitude) < 0.001 && Math.abs(a.longitude - b.longitude) < 0.001;

/**
 * Which place the Weather tab shows. Saved on the phone, so the choice survives restarts.
 * Default is the phone's own location.
 */
export const usePlaceStore = create<PlaceState>()(
  persist(
    (set) => ({
      chosen: null,
      recent: [],
      choose: (place) =>
        set((s) => ({
          chosen: place,
          recent: [place, ...s.recent.filter((p) => !samePlace(p, place))].slice(0, MAX_RECENT),
        })),
      renameChosen: (latitude, longitude, name, detail) =>
        set((s) => {
          const rename = (p: SavedPlace) => (samePlace(p, { latitude, longitude }) ? { ...p, name, detail } : p);
          return { chosen: s.chosen && rename(s.chosen), recent: s.recent.map(rename) };
        }),
      followPhone: () => set({ chosen: null }),
      forget: (place) => set((s) => ({ recent: s.recent.filter((p) => !samePlace(p, place)) })),
    }),
    {
      name: "astral-weather-place",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ chosen: s.chosen, recent: s.recent }),
    },
  ),
);

/** False for the first moment after launch, until the saved choice has been read. */
export function usePlaceStoreReady(): boolean {
  return useSyncExternalStore(
    (onChange) => usePlaceStore.persist.onFinishHydration(onChange),
    () => usePlaceStore.persist.hasHydrated(),
    () => false,
  );
}
