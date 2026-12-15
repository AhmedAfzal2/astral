import { useEffect } from "react";
import {
  SensorType,
  useAnimatedSensor,
  useDerivedValue,
  useSharedValue,
} from "react-native-reanimated";
import { axesFromQuaternion, type Quaternion } from "../math/quaternion";
import type { EnuVector, RotationMatrix } from "../types";
import { useObserverLocation } from "./useObserverLocation";

const DEG = Math.PI / 180;

// Reanimated reorders Android's quaternion to look like iOS; this undoes it.
function enuQuaternion(
  qx: number,
  qy: number,
  qz: number,
  qw: number,
): Quaternion {
  "worklet";
  return { w: qw, x: qx, y: -qz, z: qy };
}

function turnToTrueNorth(v: EnuVector, cos: number, sin: number): EnuVector {
  "worklet";
  return {
    east: v.east * cos + v.north * sin,
    north: v.north * cos - v.east * sin,
    up: v.up,
  };
}

/**
 * The phone's rotation matrix from Android's own fused rotation vector sensor,
 * computed entirely on the UI thread. Android only for now.
 * The matrix is in true-north East-North-Up (see RotationMatrix).
 * Read `matrix` in worklets (Skia, useAnimatedReaction); it never re-renders React.
 * The sensor runs while the component is mounted, so mount it only where it is shown.
 */
export function useRotationMatrix(enabled?: boolean) {
  const location = useObserverLocation();
  const { sensor, isAvailable } = useAnimatedSensor(SensorType.ROTATION, {
    adjustToInterfaceOrientation: false,
  });

  const declination = useSharedValue(0);
  useEffect(() => {
    declination.set(location.declination ?? 0);
  }, [declination, location.declination]);

  const matrix = useDerivedValue<RotationMatrix | null>(() => {
    if (!enabled) return null;
    const { qx, qy, qz, qw } = sensor.get();
    if (qx === 0 && qy === 0 && qz === 0 && qw === 0) return null;
    const axes = axesFromQuaternion(enuQuaternion(qx, qy, qz, qw));
    const cos = Math.cos(declination.get() * DEG);
    const sin = Math.sin(declination.get() * DEG);
    const r = turnToTrueNorth(axes.r, cos, sin);
    const u = turnToTrueNorth(axes.u, cos, sin);
    const f = turnToTrueNorth(axes.f, cos, sin);
    return {
      r,
      u,
      f,
      R: [
        r.east,
        u.east,
        -f.east,
        r.north,
        u.north,
        -f.north,
        r.up,
        u.up,
        -f.up,
      ],
      timestamp: Date.now(),
    };
  });

  return {
    matrix,
    isAvailable,
    observer: location.observer,
    declination: location.declination,
  };
}
