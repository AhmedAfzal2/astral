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
  /** If no valid sensor data arrives within this time, status becomes "no-data". */
  noDataTimeoutMs: 3000,
  /** Normal Earth magnetic field strength range in µT. Outside it, expect interference. */
  expectedFieldMicroTesla: { min: 25, max: 65 },
} as const;
