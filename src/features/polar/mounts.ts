import "expo-sqlite/localStorage/install";

import { ioptronRing, starAdventurerRing } from "./reticle";

export type ReticleStyle = "sky-watcher" | "ioptron" | "clock";

export type Mount = {
  id: string;
  name: string;
  reticle: ReticleStyle;
  /** Whether this mount's polar scope shows the sky turned 180 degrees. */
  upsideDown: boolean;
  /** Number printed at the start of the clock: some reticles print 0, others 12. */
  firstNumber: 0 | 12;
  /** Which ring Polaris belongs on, if the reticle has more than one. `distance` is in arcminutes from the pole. */
  ringFor?: (polaris: { year: number; distance: number }) => string;
};

export const MOUNTS: readonly Mount[] = [
  {
    id: "sky-watcher-star-adventurer",
    name: "Sky-Watcher",
    reticle: "sky-watcher",
    upsideDown: true,
    firstNumber: 0,
    ringFor: ({ year }) => starAdventurerRing(year),
  },
  {
    id: "ioptron-accualign",
    name: "iOptron",
    reticle: "ioptron",
    upsideDown: true,
    firstNumber: 12,
    ringFor: ({ distance }) => ioptronRing(distance),
  },
  { id: "generic-clock", name: "Generic clock", reticle: "clock", upsideDown: false, firstNumber: 0 },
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
