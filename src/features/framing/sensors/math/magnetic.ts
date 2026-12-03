import type { Vec3 } from "../types";
import { RAD, clamp } from "./angles";
import { dot, length, normalize } from "./vector";

/**
 * Decides whether the magnetometer can be trusted for heading.
 *
 * Earth's field has a fixed strength and dip angle (how steeply it points into the ground)
 * at a given place, whatever the phone's orientation. Metal nearby changes one or both,
 * often bending the direction without changing the strength much. The monitor learns the
 * local "normal" while readings look clean, and distrusts the magnetometer when the field
 * deviates from it. No world magnetic model is needed, so it works anywhere.
 *
 * Lasting changes (compass recalibration, a new site, slowly changing surroundings) are
 * re-learned: a deviating field that is plausible as Earth's field (within the absolute
 * strength range), stable, and persistent becomes the new normal. Strong or fluctuating
 * disturbances never qualify, so metal brought near is not learned.
 *
 * Limitation: a mild, perfectly steady distortion (still within Earth's range) is
 * indistinguishable from Earth's field by a magnetometer alone and will be learned, exactly
 * as it would be if the app started next to it. Reference-star calibration covers that case.
 */

export type MagneticDistrust =
  /** Strength outside Earth's range, or far from the learned normal. */
  | "strength"
  /** Dip angle far from the learned normal: the field is bent. */
  | "direction"
  /** Recently disturbed (or just started); waiting for clean readings before trusting again. */
  | "settling";

export type MagneticCheckConfig = {
  /** Earth's field strength range anywhere on the planet (µT). */
  minMicroTesla: number;
  maxMicroTesla: number;
  /** Allowed relative difference from the learned strength (0.15 = 15%). */
  strengthTolerance: number;
  /** Allowed difference from the learned dip angle (degrees). */
  dipToleranceDegrees: number;
  /** Clean readings needed before trusting again (s). */
  retrustSeconds: number;
  /** Learning speed once settled (s). Slow, so short disturbances aren't learned. */
  learningTimeConstantSeconds: number;
  /** Faster learning during the first clean seconds, so a good normal is found quickly. */
  warmupSeconds: number;
  warmupTimeConstantSeconds: number;
  /** Smoothing weight for new dip readings (0..1). */
  dipSmoothing: number;
  /** A deviating field must stay stable this long to become the new normal (s). */
  relearnSeconds: number;
  /** "Stable" means staying within this relative strength band (0.05 = 5%)... */
  relearnStrengthBand: number;
  /** ...and this dip band (degrees) around its own running average. */
  relearnDipBandDegrees: number;
  /** Averaging time for that running average (s). */
  relearnAveragingSeconds: number;
};

/** A deviating field being watched to see if it is a lasting new normal. */
type RelearnCandidate = { strength: number; dip: number; seconds: number };

export type MagneticMonitorState = {
  /** Learned normal strength (µT) and dip (degrees), or null before anything was learned. */
  reference: { strength: number; dip: number } | null;
  learnedSeconds: number;
  smoothedDip: number | null;
  cleanSeconds: number;
  trusted: boolean;
  distrust: MagneticDistrust | null;
  candidate: RelearnCandidate | null;
};

export const INITIAL_MAGNETIC_STATE: MagneticMonitorState = {
  reference: null,
  learnedSeconds: 0,
  smoothedDip: null,
  cleanSeconds: 0,
  trusted: false,
  distrust: "settling",
  candidate: null,
};

/** Angle of the field below the horizontal plane, in degrees (positive = pointing down). */
export function dipAngle(field: Vec3, gravityDown: Vec3): number | null {
  const f = normalize(field);
  const down = normalize(gravityDown);
  if (!f || !down) return null;
  return Math.asin(clamp(dot(f, down), -1, 1)) * RAD;
}

/**
 * Instant check of a single raw sample against the learned normal, with no smoothing delay.
 * The monitor's smoothed checks react within a few tenths of a second; a sudden strong
 * disturbance (e.g. a laptop placed next to the phone) can steer the heading in that window.
 * Fusion should use a sample's heading only if this also passes.
 *
 * Dip uses twice the normal tolerance here, because a single raw reading is noisier.
 */
export function isSamplePlausible(
  state: MagneticMonitorState,
  rawField: Vec3,
  gravityDown: Vec3,
  rotatingFast: boolean,
  config: MagneticCheckConfig,
): boolean {
  const strength = length(rawField);
  if (strength < config.minMicroTesla || strength > config.maxMicroTesla) return false;
  const { reference } = state;
  if (!reference) return true;
  if (Math.abs(strength / reference.strength - 1) > config.strengthTolerance) return false;
  if (rotatingFast) return true;
  const dip = dipAngle(rawField, gravityDown);
  return dip === null || Math.abs(dip - reference.dip) <= 2 * config.dipToleranceDegrees;
}

/**
 * Advances the monitor by one magnetometer sample.
 * @param strengthField Smoothed field (µT), for the strength check.
 * @param rawField Unsmoothed field (µT) and `gravityDown`, for the dip angle.
 * @param rotatingFast While true, the dip check and learning pause: gravity and magnetometer
 *   readings arrive with different delays, so the dip looks wrong during fast rotation.
 */
export function updateMagneticMonitor(
  state: MagneticMonitorState,
  strengthField: Vec3,
  rawField: Vec3,
  gravityDown: Vec3,
  dt: number,
  rotatingFast: boolean,
  config: MagneticCheckConfig,
): MagneticMonitorState {
  const strength = length(strengthField);
  const rawDip = dipAngle(rawField, gravityDown);
  const smoothedDip =
    rawDip === null
      ? state.smoothedDip
      : state.smoothedDip === null
        ? rawDip
        : state.smoothedDip + config.dipSmoothing * (rawDip - state.smoothedDip);

  const { reference } = state;
  let anomaly: MagneticDistrust | null = null;
  if (strength < config.minMicroTesla || strength > config.maxMicroTesla) {
    anomaly = "strength";
  } else if (reference && Math.abs(strength / reference.strength - 1) > config.strengthTolerance) {
    anomaly = "strength";
  } else if (
    reference &&
    !rotatingFast &&
    smoothedDip !== null &&
    Math.abs(smoothedDip - reference.dip) > config.dipToleranceDegrees
  ) {
    anomaly = "direction";
  }

  if (anomaly) {
    const plausible = strength >= config.minMicroTesla && strength <= config.maxMicroTesla;
    let candidate = state.candidate;
    if (!plausible) {
      candidate = null; // strong metal or magnets: never a new normal
    } else if (!rotatingFast && smoothedDip !== null) {
      candidate = trackCandidate(candidate, strength, smoothedDip, dt, config);
      if (candidate.seconds >= config.relearnSeconds) {
        // Lasting, stable change: adopt it, then trust again after the usual clean period.
        return {
          reference: { strength: candidate.strength, dip: candidate.dip },
          learnedSeconds: 0,
          smoothedDip,
          cleanSeconds: 0,
          trusted: false,
          distrust: "settling",
          candidate: null,
        };
      }
    } // rotating fast: dip is unreliable, so the candidate is neither advanced nor reset
    return { ...state, smoothedDip, cleanSeconds: 0, trusted: false, distrust: anomaly, candidate };
  }

  const cleanSeconds = state.cleanSeconds + dt;
  const trusted = state.trusted || cleanSeconds >= config.retrustSeconds;
  if (!trusted) {
    return { ...state, smoothedDip, cleanSeconds, distrust: "settling", candidate: null };
  }

  // Learn the local normal only from trusted, steady readings.
  let nextReference = reference;
  let learnedSeconds = state.learnedSeconds;
  if (!rotatingFast && smoothedDip !== null) {
    const timeConstant =
      learnedSeconds < config.warmupSeconds
        ? config.warmupTimeConstantSeconds
        : config.learningTimeConstantSeconds;
    const k = Math.min(1, dt / timeConstant);
    nextReference = reference
      ? {
          strength: reference.strength + k * (strength - reference.strength),
          dip: reference.dip + k * (smoothedDip - reference.dip),
        }
      : { strength, dip: smoothedDip };
    learnedSeconds += dt;
  }

  return {
    reference: nextReference,
    learnedSeconds,
    smoothedDip,
    cleanSeconds,
    trusted: true,
    distrust: null,
    candidate: null,
  };
}

/** Continues watching a candidate if the field stayed within its band; otherwise restarts. */
function trackCandidate(
  candidate: RelearnCandidate | null,
  strength: number,
  dip: number,
  dt: number,
  config: MagneticCheckConfig,
): RelearnCandidate {
  if (
    !candidate ||
    Math.abs(strength / candidate.strength - 1) > config.relearnStrengthBand ||
    Math.abs(dip - candidate.dip) > config.relearnDipBandDegrees
  ) {
    return { strength, dip, seconds: 0 };
  }
  const k = Math.min(1, dt / config.relearnAveragingSeconds);
  return {
    strength: candidate.strength + k * (strength - candidate.strength),
    dip: candidate.dip + k * (dip - candidate.dip),
    seconds: candidate.seconds + dt,
  };
}
