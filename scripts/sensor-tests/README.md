# Sensor tests

Checks `src/features/framing/sensors/math/geomagnetic.ts`, which gives the true-north correction
used by `useRotationMatrix`.

```
node scripts/sensor-tests/run.js
```

- `fixtures/wmm2025-test-values.txt`: NOAA's official World Magnetic Model test values (public domain,
  https://www.ncei.noaa.gov/products/world-magnetic-model). All 100 points must match within 0.01°.
