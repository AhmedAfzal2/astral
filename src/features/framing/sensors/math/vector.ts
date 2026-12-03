import type { Vec3 } from "../types";

export const vec3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

export const add = (a: Vec3, b: Vec3): Vec3 => vec3(a.x + b.x, a.y + b.y, a.z + b.z);

export const sub = (a: Vec3, b: Vec3): Vec3 => vec3(a.x - b.x, a.y - b.y, a.z - b.z);

export const scale = (a: Vec3, k: number): Vec3 => vec3(a.x * k, a.y * k, a.z * k);

export const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

export const cross = (a: Vec3, b: Vec3): Vec3 =>
  vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

export const length = (a: Vec3): number => Math.sqrt(dot(a, a));

/** Returns null for (near-)zero vectors instead of producing NaN. */
export function normalize(a: Vec3): Vec3 | null {
  const len = length(a);
  return len < 1e-9 ? null : scale(a, 1 / len);
}

/** Exponential low-pass filter. `alpha` is the weight of the new sample (0..1). */
export function lowPass(previous: Vec3 | null, next: Vec3, alpha: number): Vec3 {
  if (!previous) return next;
  return vec3(
    previous.x + alpha * (next.x - previous.x),
    previous.y + alpha * (next.y - previous.y),
    previous.z + alpha * (next.z - previous.z),
  );
}
