export const SENSOR_CONFIG = {
  /**
   * Requested time between sensor samples per platform, chosen for ~60 samples per second
   * (read it with `Platform.select`). iOS uses it exactly (1000/60 ms). Android (expo-sensors)
   * passes a sample on only after MORE than this many whole ms, so 15 ms gives ~16-17 ms.
   */
  sampleIntervalMs: { android: 15, default: 1000 / 60 },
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
  /**
   * Smooth on-screen motion (see math/smoothing.ts), driven by the gyroscope's rotation speed.
   * Chosen against fixed targets (scripts/sensor-tests) using Pixel 7a recordings (still on a
   * table, hand-held moves) and simulation at ~60 Hz sensor / 90 Hz screen: shake ≤ 1 dp on a
   * mount (≤ 2 dp at 1° zoom), follows the hand when held, lag ≤ 50 ms at 30°/s and ≤ 200 ms
   * when slowly aiming at 1° zoom, settles within 300 ms, never overshoots, steps even within 5%.
   */
  smoothing: {
    /**
     * Draw this far in the past so a sample exists on both sides. This is only the starting
     * value: it is learned on each phone from how old the newest reading is at each frame.
     */
    interpolationDelayMs: 25,
    renderDelay: {
      /** 99% of frames must have a reading newer than the drawing time. */
      coverage: 0.99,
      marginMs: 1,
      minMs: 10,
      maxMs: 60,
      memoryMs: 5000,
      /** ~1 s of frames before adapting. */
      warmupFrames: 60,
      /** Grow fast (a short delay stutters), shrink slowly (a long one only adds lag). */
      maxIncreasePerSecond: 10,
      maxDecreasePerSecond: 1,
    },
    /** Longer gaps (e.g. app paused) jump instead of sweeping slowly. */
    maxGapMs: 200,
    /**
     * When a reading arrives later than the drawing delay allows (~1% of frames), continue the
     * newest reading's gyroscope rotation for up to this long instead of freezing for a frame.
     */
    maxPredictMs: 50,
    /** Enough readings to cover the longest drawing delay even at 100+ readings per second. */
    historyLength: 12,
    /**
     * How fast the sensor-to-local clock offset may grow (ms per sample), to follow clock drift.
     * 0.001 ms per sample follows up to ~60 ppm; more would add timing jitter to every sample.
     */
    clockCreepMs: 0.001,
    /** Still cutoff per degree of field of view (Hz/°): zoomed in = steadier. */
    cutoffPerDegree: 0.02,
    maxStillCutoff: 5,
    /** Cutoff rise per °/s of rotation: less lag when moving. */
    beta: 6,
    /** Cutoff for smoothing the rotation speed (Hz). */
    derivativeCutoff: 1,
    /**
     * Gyroscope speed of a phone lying still (°/s). Starting value (Pixel 7a); learned on each
     * phone from its quietest windows of the last 2 minutes.
     */
    speedNoiseFloor: 0.2,
    noiseFloor: {
      /** ~1 s at 60 readings per second. */
      windowSamples: 60,
      horizonMs: 120_000,
      /** Median of the 5 quietest windows, i.e. after ~5 s lying still. */
      quietWindows: 5,
      /** mean + 3 standard deviations ≈ the 99th percentile of a still gyroscope's speed. */
      spreads: 3,
      /** Noise adds up to ~0.14 of its motion over 60 readings, steady turning to ~1. */
      maxSteadiness: 0.4,
      /**
       * Limits (°/s). Measured on a Pixel 7a: still on a table 0.16 to 0.20, held by hand at
       * least 3.0. A 1.0 cap is 3x below hand tremor and leaves room for gyroscopes 5x noisier.
       */
      min: 0.03,
      max: 1.0,
    },
  },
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
