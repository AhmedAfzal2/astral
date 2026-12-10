/**
 * Sensors module: public API.
 * Other modules (e.g. the star map) must import only from here, never from internal files.
 *
 * Pick the hook for the coordinates you need:
 * - useHorizontalPointing → azimuth / altitude / roll (no GPS needed)
 * - useEquatorialPointing → J2000 RA / Dec / position angle
 * - useSkyPointing        → both, plus diagnostics
 * - useRotationMatrix     → rotation matrix r / u / f in East-North-Up (as a ref)
 * - useNativeRotationMatrix → same matrix from the OS fused sensor, on the UI thread (shared value)
 */
export { useEquatorialPointing } from "./hooks/useEquatorialPointing";
export { useHorizontalPointing } from "./hooks/useHorizontalPointing";
export { useNativeRotationMatrix } from "./hooks/useNativeRotationMatrix";
export { useRotationMatrix } from "./hooks/useRotationMatrix";
export { useSkyPointing } from "./hooks/useSkyPointing";
export { useSmoothedRotation } from "./hooks/useSmoothedRotation";
export type { CameraAxes } from "./math/quaternion";
export {
  computeEquatorialPointing,
  computeHorizontalPointing,
  computeRotationMatrix,
  computeSkyPointing,
} from "./math/pointing";
export {
  type HorizonFrame,
  horizonFrame,
  horizontalToEquatorial,
  localSiderealTime,
} from "./math/equatorial";
export { formatDec, formatRA, type Precision } from "./format";
export type {
  EquatorialCoordinates,
  EquatorialPointing,
  HorizontalCoordinates,
  HorizontalPointing,
  ObserverLocation,
  RotationMatrix,
  SensorStatus,
  SkyPointing,
  Vec3,
} from "./types";
