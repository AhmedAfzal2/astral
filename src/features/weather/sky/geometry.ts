/**
 * Pure drawing maths for the sky header: returns SVG path strings and points,
 * so it can be checked without a phone and drawn by Skia unchanged.
 */

export type Point = { x: number; y: number };

/**
 * Screen position of a body. The view looks toward the equator (south in the northern
 * hemisphere, north in the southern), so the Sun rises on the correct side everywhere.
 */
export function bodyPosition(
  az: number,
  alt: number,
  latitude: number,
  width: number,
  horizonY: number,
  topY: number,
): Point {
  const centre = latitude >= 0 ? 180 : 0;
  const fromCentre = ((az - centre + 540) % 360) - 180; // -180..180, negative = left
  const x = width / 2 + (fromCentre / 180) * (width / 2) * 0.95;
  // sin() lifts low bodies faster, so a winter noon Sun (~30°) still clears the mountains.
  const clamped = Math.max(-10, Math.min(90, alt));
  const y = horizonY - Math.sin((clamped * Math.PI) / 180) * (horizonY - topY);
  return { x, y };
}

/**
 * Lit part of the Moon as a closed path.
 * fraction: 0 new .. 1 full. litOnRight: which side faces the Sun on screen.
 * The lit limb is a half circle; the terminator is a half ellipse whose width
 * follows the phase.
 */
export function moonLitPath(cx: number, cy: number, r: number, fraction: number, litOnRight: boolean): string {
  const s = litOnRight ? 1 : -1;
  const k = Math.min(1, Math.max(0, fraction));
  const steps = 24;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const th = -Math.PI / 2 + (Math.PI * i) / steps; // top -> bottom along the limb
    pts.push(`${(cx + s * r * Math.cos(th)).toFixed(2)} ${(cy + r * Math.sin(th)).toFixed(2)}`);
  }
  for (let i = steps; i >= 0; i--) {
    const th = -Math.PI / 2 + (Math.PI * i) / steps; // bottom -> top along the terminator
    const x = cx - s * r * (2 * k - 1) * Math.cos(th);
    pts.push(`${x.toFixed(2)} ${(cy + r * Math.sin(th)).toFixed(2)}`);
  }
  return `M ${pts.join(" L ")} Z`;
}

/** Ridge outlines as fractions of the width/height; tweak these to reshape the mountains. */
const RIDGES = {
  far: [[0, 0.7], [0.2, 0.56], [0.33, 0.65], [0.51, 0.5], [0.69, 0.66], [0.85, 0.57], [1, 0.64]],
  mid: [[0, 0.8], [0.15, 0.72], [0.3, 0.78], [0.46, 0.68], [0.64, 0.79], [0.8, 0.73], [1, 0.8]],
  near: [[0, 0.9], [0.28, 0.88], [0.5, 0.86], [0.72, 0.9], [1, 0.88]],
} as const;

/** Pine-tree tips on the nearest ridge: [x fraction, height in px]. */
const TREES = [[0.11, 22], [0.15, 14], [0.47, 26], [0.52, 16], [0.86, 20], [0.9, 13]] as const;

export function ridgePath(layer: keyof typeof RIDGES, width: number, height: number): string {
  const pts = RIDGES[layer].map(([fx, fy]) => `${(fx * width).toFixed(1)} ${(fy * height).toFixed(1)}`);
  let d = `M 0 ${height} L ${pts.join(" L ")} L ${width} ${height} Z`;
  if (layer === "near") {
    for (const [fx, h] of TREES) {
      const x = fx * width;
      const base = height * 0.885;
      d += ` M ${(x - 6).toFixed(1)} ${base} L ${x.toFixed(1)} ${(base - h).toFixed(1)} L ${(x + 6).toFixed(1)} ${base} Z`;
    }
  }
  return d;
}

/** Same "random" stars every time (seeded), so they don't jump around between renders. */
export function starField(count: number, width: number, height: number, seed = 7): { small: Point[]; bright: Point[] } {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const small: Point[] = [];
  const bright: Point[] = [];
  for (let i = 0; i < count; i++) {
    const p = { x: rand() * width, y: rand() * height * 0.62 };
    (rand() < 0.2 ? bright : small).push(p);
  }
  return { small, bright };
}
