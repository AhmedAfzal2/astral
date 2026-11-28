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
   * ~5x less jitter than magnetometer-only, ~0.3° error during a 45°/s turn.
   */
  fusion: {
    enabled: true,
    /** How fast gravity/magnetometer correct the gyro (1/s). Higher = less drift, more jitter. */
    correctionGain: 0.5,
    /** How fast the gyro bias is learned (1/s²). */
    biasGain: 0.02,
    /** Gyro gaps longer than this (e.g. app paused) are skipped instead of integrated. */
    maxStepSeconds: 0.2,
  },
  /** If no valid sensor data arrives within this time, status becomes "no-data". */
  noDataTimeoutMs: 3000,
  /** Normal Earth magnetic field strength range in µT. Outside it, expect interference. */
  expectedFieldMicroTesla: { min: 25, max: 65 },
} as const;
