/**
 * Sensors module: public API.
 * Other modules (e.g. the star map) must import only from here, never from internal files.
 *
 * - useRotationMatrix       → rotation matrix r / u / f in East-North-Up (as a ref)
 * - useNativeRotationMatrix → same matrix from the OS fused sensor, on the UI thread (shared value)
 */
export { useNativeRotationMatrix } from "./hooks/useNativeRotationMatrix";
export { useRotationMatrix } from "./hooks/useRotationMatrix";
export type { RotationMatrix } from "./types";
