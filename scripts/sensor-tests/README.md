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

- `simulation.js`: blending and filter tests on a simulated phone (57 Hz sensor with timing
  jitter, 5 to 11 ms delivery delay, 90 Hz screen). Sensor noise is modelled on the recording
  below: 0.035° RMS, mostly slower than 1 Hz.
- `replay.js`: replays a real recording through the same code as `useSmoothedRotation`.
- `fixtures/pixel7a-still-60s.csv`: 60 s from a Pixel 7a lying still
  (`sensorTimeMs,arrivalMs,w,x,y,z` per sample).

Shake is measured like the Sensor Lab "Smoothing" card: wobble within 2 s windows.

## Targets

| What | Target |
|---|---|
| Shake, phone still | ≤ 1 dp (≤ 2 dp at 1° zoom) |
| Lag, 30°/s turn | ≤ 50 ms |
| Settling after a stop | within 1 dp in ≤ 300 ms |
| Overshoot | none |
| Step evenness at 90 Hz | within 5% |
