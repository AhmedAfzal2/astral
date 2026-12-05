import type { EnuVector } from "../types";

/** Unit quaternion rotating device axes into East-North-Up. */
export type Quaternion = { w: number; x: number; y: number; z: number };

export type CameraAxes = { r: EnuVector; u: EnuVector; f: EnuVector };

function normalized(q: Quaternion): Quaternion {
  "worklet";
  const n = Math.hypot(q.w, q.x, q.y, q.z);
  return { w: q.w / n, x: q.x / n, y: q.y / n, z: q.z / n };
}

/** From the camera axes (columns r, u, b = -f of the device-to-ENU rotation). */
export function quaternionFromAxes({ r, u, f }: CameraAxes): Quaternion {
  "worklet";
  const m00 = r.east, m01 = u.east, m02 = -f.east;
  const m10 = r.north, m11 = u.north, m12 = -f.north;
  const m20 = r.up, m21 = u.up, m22 = -f.up;
  const trace = m00 + m11 + m22;
  if (trace > 0) {
    const s = 2 * Math.sqrt(trace + 1);
    return normalized({ w: s / 4, x: (m21 - m12) / s, y: (m02 - m20) / s, z: (m10 - m01) / s });
  }
  if (m00 > m11 && m00 > m22) {
    const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
    return normalized({ w: (m21 - m12) / s, x: s / 4, y: (m01 + m10) / s, z: (m02 + m20) / s });
  }
  if (m11 > m22) {
    const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
    return normalized({ w: (m02 - m20) / s, x: (m01 + m10) / s, y: s / 4, z: (m12 + m21) / s });
  }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
  return normalized({ w: (m10 - m01) / s, x: (m02 + m20) / s, y: (m12 + m21) / s, z: s / 4 });
}

export function axesFromQuaternion({ w, x, y, z }: Quaternion): CameraAxes {
  "worklet";
  return {
    r: { east: 1 - 2 * (y * y + z * z), north: 2 * (x * y + w * z), up: 2 * (x * z - w * y) },
    u: { east: 2 * (x * y - w * z), north: 1 - 2 * (x * x + z * z), up: 2 * (y * z + w * x) },
    f: { east: -2 * (x * z + w * y), north: -2 * (y * z - w * x), up: -(1 - 2 * (x * x + y * y)) },
  };
}

/** Rotation angle between two orientations, in radians. */
export function angleBetween(a: Quaternion, b: Quaternion): number {
  "worklet";
  const d = Math.abs(a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z);
  return 2 * Math.acos(Math.min(1, d));
}

/**
 * Turns an orientation further at a gyroscope rate measured around the device's own axes
 * (degrees per second), for `seconds`: q ⊗ exp(ω t / 2).
 */
export function turnByDeviceRate(
  q: Quaternion,
  rate: { x: number; y: number; z: number },
  seconds: number,
): Quaternion {
  "worklet";
  const speed = Math.hypot(rate.x, rate.y, rate.z);
  const angle = (speed * seconds * Math.PI) / 180;
  if (angle < 1e-12) return q;
  const s = Math.sin(angle / 2) / speed;
  const d = { w: Math.cos(angle / 2), x: rate.x * s, y: rate.y * s, z: rate.z * s };
  return normalized({
    w: q.w * d.w - q.x * d.x - q.y * d.y - q.z * d.z,
    x: q.w * d.x + q.x * d.w + q.y * d.z - q.z * d.y,
    y: q.w * d.y - q.x * d.z + q.y * d.w + q.z * d.x,
    z: q.w * d.z + q.x * d.y - q.y * d.x + q.z * d.w,
  });
}

/** Constant-speed blend from a (t = 0) to b (t = 1), always the short way round. */
export function slerp(a: Quaternion, b: Quaternion, t: number): Quaternion {
  "worklet";
  let d = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z;
  const sign = d < 0 ? -1 : 1;
  d *= sign;
  if (d > 0.9995) {
    return normalized({
      w: a.w + t * (sign * b.w - a.w),
      x: a.x + t * (sign * b.x - a.x),
      y: a.y + t * (sign * b.y - a.y),
      z: a.z + t * (sign * b.z - a.z),
    });
  }
  const theta = Math.acos(d);
  const wa = Math.sin((1 - t) * theta) / Math.sin(theta);
  const wb = (sign * Math.sin(t * theta)) / Math.sin(theta);
  return {
    w: wa * a.w + wb * b.w,
    x: wa * a.x + wb * b.x,
    y: wa * a.y + wb * b.y,
    z: wa * a.z + wb * b.z,
  };
}
