/**
 * Sensors module — public API.
 * Other modules (e.g. the star map) must import only from here, never from internal files.
 */
export { useSkyPointing } from "./hooks/useSkyPointing";
export { computeSkyPointing } from "./math/pointing";
export { horizontalToEquatorial, localSiderealTime } from "./math/equatorial";
export type {
  EquatorialCoordinates,
  HorizontalCoordinates,
  ObserverLocation,
  SensorStatus,
  SkyPointing,
} from "./types";
