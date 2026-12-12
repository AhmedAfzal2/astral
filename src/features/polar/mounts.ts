import "expo-sqlite/localStorage/install";

import { starAdventurerRing } from "./reticle";

export type ReticleStyle = "sky-watcher" | "clock";

export type Mount = {
  id: string;
  name: string;
  reticle: ReticleStyle;
  /** Whether this mount's polar scope shows the sky turned 180 degrees. */
  upsideDown: boolean;
  /** Where between the reticle's rings Polaris belongs that year, if it has rings for different years. */
  ringFor?: (year: number) => string;
};

export const MOUNTS: readonly Mount[] = [
  {
    id: "sky-watcher-star-adventurer",
    name: "Sky-Watcher",
    reticle: "sky-watcher",
    upsideDown: true,
    ringFor: starAdventurerRing,
  },
  { id: "generic-clock", name: "Generic clock", reticle: "clock", upsideDown: false },
];

const SAVED_MOUNT_KEY = "polar-scope-mount";

/** The mount chosen last time, or the first one if none was saved or it no longer exists. */
export function loadMount(): Mount {
  const id = localStorage.getItem(SAVED_MOUNT_KEY);
  return MOUNTS.find((mount) => mount.id === id) ?? MOUNTS[0];
}

export function saveMount(mount: Mount) {
  localStorage.setItem(SAVED_MOUNT_KEY, mount.id);
}
