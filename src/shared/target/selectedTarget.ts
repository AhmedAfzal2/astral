import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { SelectedTarget } from "./types";

type State = {
  /** The chosen target, or null if none. */
  target: SelectedTarget | null;
  /** Choose a target (replaces the previous one). */
  setTarget: (target: Omit<SelectedTarget, "chosenAt">) => void;
  clearTarget: () => void;
};

/**
 * The app-wide "my target". Saved on the phone, so it survives restarts.
 *
 * In a component:   const target = useSelectedTarget((s) => s.target);
 * Outside React:    useSelectedTarget.getState().target
 * To change it:     useSelectedTarget.getState().setTarget({...}) or clearTarget()
 */
export const useSelectedTarget = create<State>()(
  persist(
    (set) => ({
      target: null,
      setTarget: (target) => set({ target: { ...target, chosenAt: Date.now() } }),
      clearTarget: () => set({ target: null }),
    }),
    {
      name: "astral-selected-target",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ target: s.target }),
    },
  ),
);
