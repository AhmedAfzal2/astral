export const MAX_FOV = 70;
export const MIN_FOV = 1;

export const TINT_COLORS = [
  "#9bb0ff",
  "#cad7ff",
  "#f8f7ff",
  "#ffe2a8",
  "#ffb27a",
];

export const MAX_STARS = 10000; // TODO: try to get actual number of max stars

// magnitude limit of stars displayed for a given fov
export function getDisplayMagLimitWorklet(fov: number): number {
  "worklet";
  const t = Math.max(0, Math.min(1, (MAX_FOV - fov) / (MAX_FOV - 15)));
  return 4.2 + t * (6.5 - 4.2);
}

// magnitude limit of stars whos labels are displayed for a given fov
export function getLabelMagLimitWorklet(fov: number): number {
  "worklet";
  const t = Math.max(0, Math.min(1, (MAX_FOV - fov) / (MAX_FOV - MIN_FOV)));
  return 1 + t * (5 - 1);
}
