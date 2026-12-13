export type EnuVector = { east: number; north: number; up: number };

export type ObserverLocation = {
  latitude: number;
  longitude: number;
  height: number;
};

/**
 * The phone's orientation as a rotation matrix in the local true-north East-North-Up frame.
 * R converts device coordinates to world (v_world = R · v_device); its columns are the
 * phone's own axes expressed in East/North/Up. Same convention as Android's
 * SensorManager.getRotationMatrix, corrected to true north.
 */
export type RotationMatrix = {
  /** Device +x: the right edge of the screen. */
  r: EnuVector;
  /** Device +y: the top edge of the screen. */
  u: EnuVector;
  /** Back camera direction (device −z). */
  f: EnuVector;
  /** Row-major 3×3. Rows = east, north, up; columns = r, u, b (b = −f, out of the screen). */
  R: readonly number[];
  /** Unix time in milliseconds when this sample was computed. */
  timestamp: number;
};

export type SensorStatus =
  | "initializing"
  /** Required hardware is missing. */
  | "unavailable"
  /** Hardware exists but no data arrived in time (blocked by OS/browser, or sensor silent). */
  | "no-data"
  | "permission-denied"
  | "ready";
