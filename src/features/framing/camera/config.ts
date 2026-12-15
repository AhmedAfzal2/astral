export const MAX_FOV = 70;
export const MIN_FOV = 1;

export const TINT_COLORS = [
  "#859fff",
  "#9ab3ff",
  "#f8f7ff",
  "#ffda91",
  "#ffa462",
];

export const MAX_STARS = 10000; // TODO: try to get actual number of max stars

// ---------- star size and brightness (ported from Stellarium desktop) ----------
// Sources: StelSkyDrawer::update / computeRCMag and StelToneReproducer.
// Assumes Stellarium's defaults: atmosphere on, star scales 1.0, dark moonless sky.

// Naked-eye limiting magnitude of the simulated sky. Stellarium defaults to Bortle 3.
// Bortle 2 = 7.25, 3 = 6.75, 4 = 6.25, 5 = 5.75, 6 = 5.25
const SKY_NELM = 6.25;

const MIN_ADAPT_FOV = 0.1;
const MAX_ADAPT_FOV = 70;
const MIN_STAR_RADIUS = 1.2; // fainter stars keep this radius and get dimmer instead
const MAX_LINEAR_RADIUS = 8; // growth slows down above this
const MIN_LUMINANCE = 0.05; // dimmer stars are hidden

// Star radii include the glow. This is how much of the radius looks solid
export const GLOW_CORE = 0.53;

const LN_FLUX_PER_MAG = 0.92103; // ln(10) / 2.5

/** Eye adaptation curve (Devlin et al., section 4.2) */
function getAdaptation(luminance: number) {
  const l = Math.log10(luminance);
  return {
    alpha: 0.4 * l + 1.619,
    beta: -0.4 * l * l + 0.218 * l + 6.1642,
  };
}

/**
 * Stellarium's star radius reduces to
 * ln(radius) = lnScale - 2 * power * ln(fov) - power * LN_FLUX_PER_MAG * mag
 */
function computeStarCurve() {
  const display = getAdaptation(50); // display adaptation luminance, cd/m^2
  const world = getAdaptation(3.75); // dark sky, cd/m^2
  const alphaRatio = world.alpha / display.alpha;
  const power = 0.7 * alphaRatio;

  const lnInputScale = Math.log(3.3541) - 0.404 * (16.5 - 2 * SKY_NELM);
  const lnLambert = Math.log(Math.PI * 1e-4);
  const lnPointSource = Math.log(
    ((2025000 / 50) * 3600) / (0.25 * 0.25) / 1.4, // 0.25 = eye resolution
  );
  const lnDisplay =
    ((world.beta - display.beta) / display.alpha) * Math.LN10 -
    lnLambert -
    Math.log(100); // max display luminance, cd/m^2

  const lnFluxAtMagZero =
    lnInputScale + lnPointSource + lnLambert - LN_FLUX_PER_MAG * 12.12331;

  return {
    power,
    lnScale: power * lnFluxAtMagZero + 0.7 * (lnDisplay + Math.log(70)),
  };
}

const { power: STAR_POWER, lnScale: STAR_LN_SCALE } = computeStarCurve();
const LN_RADIUS_PER_MAG = STAR_POWER * LN_FLUX_PER_MAG;
const LN_MIN_VISIBLE_RADIUS = Math.log(
  MIN_STAR_RADIUS * Math.cbrt(MIN_LUMINANCE),
);

/** Faintest magnitude drawn, i.e. where luminance falls to MIN_LUMINANCE */
export function getDisplayMagLimitWorklet(fov: number): number {
  "worklet";
  const adaptedFov = Math.max(MIN_ADAPT_FOV, Math.min(MAX_ADAPT_FOV, fov));
  const lnRadiusAtMagZero =
    STAR_LN_SCALE - 2 * STAR_POWER * Math.log(adaptedFov);
  return (lnRadiusAtMagZero - LN_MIN_VISIBLE_RADIUS) / LN_RADIUS_PER_MAG;
}

export const LUMINANCE_LEVELS = 16;

/** Opacity of a luminance level: the middle of its range, except the top is opaque */
export function getLevelAlpha(level: number): number {
  return level === LUMINANCE_LEVELS - 1 ? 1 : (level + 0.5) / LUMINANCE_LEVELS;
}

/** Radius of the star to draw, including its glow */
function getGlowRadius(rawRadius: number): number {
  if (rawRadius < MIN_STAR_RADIUS) return MIN_STAR_RADIUS;
  if (rawRadius <= MAX_LINEAR_RADIUS) return rawRadius;
  return MAX_LINEAR_RADIUS + Math.sqrt(1 + rawRadius - MAX_LINEAR_RADIUS) - 1;
}

/** Only stars at the minimum radius are dimmed */
function getLuminanceLevel(rawRadius: number): number {
  const luminance = Math.min(1, Math.pow(rawRadius / MIN_STAR_RADIUS, 3));
  return Math.min(
    LUMINANCE_LEVELS - 1,
    Math.floor(luminance * LUMINANCE_LEVELS),
  );
}

// A star's size and brightness depend only on how far it is above the magnitude limit,
// so both are looked up instead of computed for every star, every frame:
// index = floor((maxMag - mag) * STAR_STEPS_PER_MAG)
export const STAR_STEPS_PER_MAG = 50;

function buildStarTables() {
  const brightestMag = -2; // a bit brighter than Sirius
  const size = Math.ceil(
    (getDisplayMagLimitWorklet(MIN_FOV) - brightestMag) * STAR_STEPS_PER_MAG,
  );
  const radii = new Float32Array(size);
  const levels = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const margin = (i + 0.5) / STAR_STEPS_PER_MAG;
    const rawRadius = Math.exp(
      LN_MIN_VISIBLE_RADIUS + LN_RADIUS_PER_MAG * margin,
    );
    radii[i] = getGlowRadius(rawRadius);
    levels[i] = getLuminanceLevel(rawRadius);
  }
  return { radii, levels };
}

export const { radii: STAR_RADII, levels: STAR_LEVELS } = buildStarTables();

// magnitude limit of stars whos labels are displayed for a given fov
export function getLabelMagLimitWorklet(fov: number): number {
  "worklet";
  const t = Math.max(0, Math.min(1, (MAX_FOV - fov) / (MAX_FOV - MIN_FOV)));
  return 1 + t * (5 - 1);
}
