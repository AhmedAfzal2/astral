/** Tunable settings for the sensors module. Kept in one place so tests can tweak them. */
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
  /** Normal Earth magnetic field strength range in µT. Outside it, expect interference. */
  expectedFieldMicroTesla: { min: 25, max: 65 },
} as const;
