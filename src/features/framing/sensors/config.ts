/** Tunable settings for the sensors module. */
export const SENSOR_CONFIG = {
  /** How often native sensors deliver samples (16 ms ≈ 60 Hz). */
  sampleIntervalMs: 16,
  /** How often React state is updated for UI readouts (10 Hz is enough for text). */
  publishIntervalMs: 100,
  /**
   * Low-pass filter weight for new samples, 0..1.
   * Lower = smoother but laggier. Gravity is already OS-fused, the magnetometer is noisy.
   */
  gravitySmoothing: 0.3,
  magneticSmoothing: 0.15,
  /**
   * Gyroscope sensor fusion (see math/fusion.ts). Gains chosen by simulation:
   * ~5x less jitter than magnetometer-only, ~0.3° error during a 45°/s turn,
   * and (with stillness detection) altitude settles within ~1 s after the phone stops.
   */
  fusion: {
    enabled: true,
    /** Correction speed while moving (1/s). Higher = less drift, more jitter. */
    correctionGain: 0.5,
    /** Tilt correction speed while still (1/s). Gravity is clean when still: settle fast. */
    stillTiltGain: 5,
    /** Heading correction speed while still (1/s). Kept gentle: the magnetometer is noisy. */
    stillHeadingGain: 0.5,
    /** How fast the gyro bias is learned, only while still (1/s²). Higher overshoots. */
    biasGain: 0.02,
    /** Below this rotation rate (rad/s, ≈1.7°/s) the phone counts as still. */
    stillRateThreshold: 0.03,
    /** ...after staying below it for this long (s). */
    stillDurationSeconds: 0.25,
    /** Gyro gaps longer than this (e.g. app paused) are skipped instead of integrated. */
    maxStepSeconds: 0.2,
  },
  /**
   * Remove atmospheric refraction before converting to RA/Dec (objects near the horizon
   * appear up to ~0.5° higher than they are). Azimuth/altitude outputs are unaffected.
   */
  refraction: true,
  /** If no valid sensor data arrives within this time, status becomes "no-data". */
  noDataTimeoutMs: 3000,
  /** When to trust the magnetometer for heading (see math/magnetic.ts). */
  magnetic: {
    /** Earth's field strength range anywhere on the planet (µT). Outside it: metal/magnets. */
    minMicroTesla: 25,
    maxMicroTesla: 65,
    /** Distrust when strength differs from the learned local normal by more than 15%... */
    strengthTolerance: 0.15,
    /** ...or the dip angle (how steeply the field points down) by more than 5°. */
    dipToleranceDegrees: 5,
    /** Clean readings needed before trusting again, so it doesn't flicker (s). */
    retrustSeconds: 1,
    /** Slow learning, so short disturbances never become the "normal" (s). */
    learningTimeConstantSeconds: 60,
    /** Fast learning during the first clean seconds after start. */
    warmupSeconds: 5,
    warmupTimeConstantSeconds: 1,
    /** Smoothing weight for new dip readings (0..1). */
    dipSmoothing: 0.15,
    /**
     * Re-learning a lasting change (recalibration, new site): a deviating field within
     * Earth's range that stays within 5% / 2° of its own average for 20 s becomes the new normal.
     */
    relearnSeconds: 20,
    relearnStrengthBand: 0.05,
    relearnDipBandDegrees: 2,
    relearnAveragingSeconds: 2,
    /** Above this rotation rate (rad/s, ≈30°/s) the dip check pauses (readings arrive out of sync). */
    rotatingFastThreshold: 0.5,
  },
} as const;
