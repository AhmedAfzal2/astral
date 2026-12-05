# Sensor smoothing tests

Checks `src/features/framing/sensors/math/smoothing.ts` against the agreed targets, using the
settings in `src/features/framing/sensors/config.ts` (`SENSOR_CONFIG.smoothing`).

```
node scripts/sensor-tests/run.js
```

Try other settings without editing the config:

```
node scripts/sensor-tests/run.js "{\"beta\":0.4,\"seed\":11}"
```

## What runs

- `simulation.js`: blending and filter tests on a simulated phone (sensor at ~60 Hz with timing
  jitter, set by `sensorPeriodMs`; 5 to 11 ms delivery delay; 90 Hz screen). Noise is modelled on the recordings:
  0.035° RMS mostly slower than 1 Hz, and gyroscope noise of 0.055°/s per axis.
- `replay.js`: replays real recordings through the same code as `useSmoothedRotation`.
- `fixtures/`, recorded on a Pixel 7a (`sensorTimeMs,arrivalMs,w,x,y,z,gyroX,gyroY,gyroZ`,
  gyroscope in °/s with its bias removed):
  - `pixel7a-still-table-66s.csv`: lying still on a table.
  - `pixel7a-handheld-moves-112s.csv`: on the table, then held by hand, slow aim, medium aim,
    a normal turn, fast turns, and back on the table (phases listed in `run.js`).
  - `wmm2025-test-values.txt`: NOAA's official World Magnetic Model test values (public domain,
    https://www.ncei.noaa.gov/products/world-magnetic-model), used by `geomagnetic.js` to check
    `sensors/math/geomagnetic.ts`. All 100 points must match within 0.01°.

Shake is measured like the Sensor Lab "Smoothing" card: wobble within 2 s windows.

## Targets

| What | Target |
|---|---|
| Shake, phone still on a table or mount | ≤ 1 dp (≤ 2 dp at 1° zoom) |
| Held by hand | view follows the hand: within 30% of the tremor |
| Lag, 30°/s turn | ≤ 50 ms |
| Lag, slow aim at 0.5°/s, 1° zoom | ≤ 200 ms |
| Lag behind the phone in the real recording | ≤ 100 ms |
| Settling after a stop | within 1 dp in ≤ 300 ms |
| Overshoot | none |
| Step evenness at 90 Hz | within 5% |
