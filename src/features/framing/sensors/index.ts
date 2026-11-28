/**
 * Sensors module — public API.
 * Other modules (e.g. the star map) must import only from here, never from internal files.
 *
 * Pick the hook for the coordinates you need:
 * - useHorizontalPointing → azimuth / altitude / roll (no GPS needed)
 * - useEquatorialPointing → J2000 RA / Dec / position angle
 * - useSkyPointing        → both, plus diagnostics
 */
export { useEquatorialPointing } from "./hooks/useEquatorialPointing";
export { useHorizontalPointing } from "./hooks/useHorizontalPointing";
export { useSkyPointing } from "./hooks/useSkyPointing";
export {
  computeEquatorialPointing,
  computeHorizontalPointing,
  computeSkyPointing,
} from "./math/pointing";
export { horizontalToEquatorial, localSiderealTime } from "./math/equatorial";
export { formatDec, formatRA, type Precision } from "./format";
export type {
  EquatorialCoordinates,
  EquatorialPointing,
  HorizontalCoordinates,
  HorizontalPointing,
  ObserverLocation,
  SensorStatus,
  SkyPointing,
} from "./types";
