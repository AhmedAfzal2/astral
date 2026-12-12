export type ReticleStyle = "sky-watcher" | "clock";

export type Mount = {
  id: string;
  name: string;
  reticle: ReticleStyle;
  /** Whether this mount's polar scope shows the sky turned 180 degrees. */
  upsideDown: boolean;
};

export const MOUNTS: readonly Mount[] = [
  { id: "sky-watcher-star-adventurer", name: "Sky-Watcher", reticle: "sky-watcher", upsideDown: true },
  { id: "generic-clock", name: "Generic clock", reticle: "clock", upsideDown: false },
];
