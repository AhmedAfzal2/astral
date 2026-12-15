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
      // Version 2: deep-sky ids follow the shared catalogue ("NGC1976", not "M42"). A target
      // saved with an old id is dropped, so the user simply picks it again.
      version: 2,
      migrate: (saved, version) => {
        const target = (saved as { target?: SelectedTarget | null } | undefined)?.target ?? null;
        return { target: version >= 2 || target?.body ? target : null } as State;
      },
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ target: s.target }),
    },
  ),
);
