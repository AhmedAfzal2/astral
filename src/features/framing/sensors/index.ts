/**
 * Sensors module: public API.
 * Other modules (e.g. the star map) must import only from here, never from internal files.
 *
 * - useRotationMatrix → the phone's rotation matrix in East-North-Up, on the UI thread (shared value)
 */
export { useRotationMatrix } from "./hooks/useRotationMatrix";
export { useObserverLocation } from "./hooks/useObserverLocation";
export type { RotationMatrix } from "./types";
