import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { SENSOR_CONFIG } from "../config";
import { useRefSnapshot } from "../hooks/useRefSnapshot";
import { useRotationMatrix } from "../hooks/useRotationMatrix";
import { useSkyPointing } from "../hooks/useSkyPointing";
import { useSmoothedRotation } from "../hooks/useSmoothedRotation";
import { localSiderealTime } from "../math/equatorial";
import { length } from "../math/vector";
import { Row, Section, VectorRows } from "./components";
import { formatDec, formatRA } from "../format";
import { EMPTY_RAW_SNAPSHOT, useRawSensors } from "./useRawSensors";
import { useLearnedValues } from "./useLearnedValues";
import { useShakeStats } from "./useShakeStats";
import { useStability } from "./useStability";

const SHAKE_ZOOMS = [1, 5, 40] as const;

/**
 * Developer screen for testing the sensors module on a real phone.
 * Not part of the shipped app flow; reachable via the /sensor-lab route.
 */
export function SensorLabScreen() {
  const [fusion, setFusion] = useState<boolean>(SENSOR_CONFIG.fusion.enabled);
  const stability = useStability();
  const isFocused = useIsFocused();
  const sky = useSkyPointing({ fusion, onPointing: stability.record, enabled: isFocused });
  const rotation = useRotationMatrix({
    fusion,
    enabled: isFocused,
    publishIntervalMs: SENSOR_CONFIG.publishIntervalMs,
  });
  const m = rotation.snapshot;
  const [shakeZoom, setShakeZoom] = useState<number>(SHAKE_ZOOMS[1]);
  const smoothed = useSmoothedRotation({ fieldOfView: shakeZoom, fusion, enabled: isFocused });
  const shake = useShakeStats(rotation.matrix, smoothed.camera, isFocused);
  const learned = useLearnedValues(smoothed.learned, isFocused);
  const screenWidth = useWindowDimensions().width;
  const toDp = (degrees: number) => `${((degrees * screenWidth) / shakeZoom).toFixed(2)} dp`;
  const raw = useRawSensors(isFocused);
  const rawSnapshot = useRefSnapshot(raw.snapshot, EMPTY_RAW_SNAPSHOT, SENSOR_CONFIG.publishIntervalMs);
  const attitude = useRefSnapshot(sky.attitude, null, SENSOR_CONFIG.publishIntervalMs);
  const wobble = useRefSnapshot(stability.stats, null, SENSOR_CONFIG.publishIntervalMs);
  const now = useNow(1000);

  const toggleFusion = () => {
    setFusion((on) => !on);
    stability.reset();
  };

  const { pointing, observer, declination } = sky;
  const fieldStrength = attitude ? length(attitude.magneticField) : null;
  const { minMicroTesla: min, maxMicroTesla: max } = SENSOR_CONFIG.magnetic;
  const fieldSuspicious = fieldStrength !== null && (fieldStrength < min || fieldStrength > max);

  return (
    <ScrollView className="flex-1 bg-black" contentContainerClassName="p-4 pb-16">
      <Section title="Status">
        <Row label="pipeline" value={sky.status} warn={sky.status !== "ready"} />
        <Row
          label="location"
          value={observer ? `${observer.latitude.toFixed(4)}, ${observer.longitude.toFixed(4)}` : "-"}
        />
        <Row
          label="declination"
          value={declination === null ? "unknown (using 0°)" : `${declination.toFixed(2)}°`}
          warn={declination === null}
        />
        <Row
          label="fusion"
          value={!attitude ? "-" : attitude.fused ? "on (gyro)" : "off"}
          warn={fusion && attitude !== null && !attitude.fused}
        />
        <Row
          label="still"
          value={!attitude || attitude.still === null ? "-" : attitude.still ? "yes (fast settling)" : "no (moving)"}
        />
        <Row
          label="magnetometer"
          value={!attitude ? "-" : attitude.magneticDistrust ? `ignored (${attitude.magneticDistrust})` : "trusted"}
          warn={attitude !== null && attitude.magneticDistrust !== null}
        />
      </Section>

      <Section
        title="Stability"
        hint="Hold the phone still. σ = typical wobble over the last 2 s. Compare fusion ON vs OFF."
      >
        <Row label="Azimuth σ" value={wobble ? `±${wobble.azimuth.toFixed(3)}°` : "-"} />
        <Row label="Altitude σ" value={wobble ? `±${wobble.altitude.toFixed(3)}°` : "-"} />
        <Row label="Dec σ" value={wobble ? `±${wobble.dec.toFixed(3)}°` : "-"} />
        <Pressable onPress={toggleFusion} className="mt-2 bg-red-950 rounded-xl py-2 items-center">
          <Text className="text-red-400 font-bold">
            Fusion: {fusion ? "ON" : "OFF"} (tap to switch)
          </Text>
        </Pressable>
      </Section>

      <Section title="Sky pointing (back camera)" hint="RA/Dec are J2000. PA = screen-top angle, north → east.">
        <Row label="RA" value={pointing ? formatRA(pointing.ra) : "-"} />
        <Row label="Dec" value={pointing ? formatDec(pointing.dec) : "-"} />
        <Row label="Position angle" value={pointing ? `${pointing.positionAngle.toFixed(1)}°` : "-"} />
        <Row label="Azimuth (true)" value={pointing ? `${pointing.azimuth.toFixed(1)}°` : "-"} />
        <Row label="Altitude" value={pointing ? `${pointing.altitude.toFixed(1)}°` : "-"} />
        <Row label="Roll" value={pointing ? `${pointing.roll.toFixed(1)}°` : "-"} />
      </Section>

      <Section
        title="Rotation matrix (East, North, Up)"
        hint="Flat, screen up, top to north: r≈(1,0,0) u≈(0,1,0) f≈(0,0,-1). Upright, camera north: r≈(1,0,0) u≈(0,0,1) f≈(0,1,0)."
      >
        <Row label="r (right edge)" value={m ? formatEnu(m.r) : "-"} />
        <Row label="u (screen top)" value={m ? formatEnu(m.u) : "-"} />
        <Row label="f (camera)" value={m ? formatEnu(m.f) : "-"} />
        <Row
          label="observer"
          value={
            rotation.observer
              ? `${rotation.observer.latitude.toFixed(4)}, ${rotation.observer.longitude.toFixed(4)}`
              : "-"
          }
        />
      </Section>

      <Section
        title="Smoothing"
        hint="Leave the phone still. Shake = how much the view would wobble at this zoom. Target ≤ 1 dp (≤ 2 dp at 1°)."
      >
        <View className="flex-row gap-2 mb-2">
          {SHAKE_ZOOMS.map((zoom) => (
            <Pressable
              key={zoom}
              onPress={() => setShakeZoom(zoom)}
              className={`flex-1 rounded-xl py-2 items-center ${zoom === shakeZoom ? "bg-red-900" : "bg-red-950"}`}
            >
              <Text className="text-red-400 font-bold">{zoom}° zoom</Text>
            </Pressable>
          ))}
        </View>
        <Row label="raw shake" value={shake ? toDp(shake.raw) : "-"} />
        <Row label="smoothed shake" value={shake ? toDp(shake.smoothed) : "-"} />
        <Row
          label="learned noise floor"
          value={learned ? `${learned.noiseFloor.toFixed(3)} °/s` : "-"}
        />
        <Row
          label="learned drawing delay"
          value={learned ? `${learned.renderDelay.toFixed(1)} ms` : "-"}
        />
      </Section>

      <Section
        title="Zenith self-test"
        hint="Point the back camera straight up. RA ≈ LST, Dec ≈ latitude (J2000 shifts both by ~0.3°)."
      >
        <Row label="Expected RA (LST)" value={observer ? formatRA(localSiderealTime(observer.longitude, now)) : "-"} />
        <Row label="Expected Dec (lat)" value={observer ? formatDec(observer.latitude) : "-"} />
      </Section>

      <Section
        title="Magnetic field"
        hint={`Earth's field is ${min}–${max} µT. Metal changes its strength or bends its dip angle.`}
      >
        <Row
          label="|B| (smoothed)"
          value={fieldStrength === null ? "-" : `${fieldStrength.toFixed(1)} µT`}
          warn={fieldSuspicious}
        />
        <Row
          label="dip angle"
          value={attitude?.magneticDip == null ? "-" : `${attitude.magneticDip.toFixed(1)}°`}
        />
      </Section>

      <Section
        title="Gyro drift"
        hint="Leave the phone still, reset, wait 5 min. Degrees accumulated = drift."
      >
        <VectorRows v={rawSnapshot.gyroDrift} />
        <Row label="elapsed" value={`${rawSnapshot.gyroDriftSeconds.toFixed(0)} s`} />
        <Pressable onPress={raw.resetDrift} className="mt-2 bg-red-950 rounded-xl py-2 items-center">
          <Text className="text-red-400 font-bold">Reset</Text>
        </Pressable>
      </Section>

      <Section title={`Accelerometer · ${rawSnapshot.accelerometer.hz} Hz`} hint="g (flat face up: z ≈ ±1)">
        <VectorRows v={rawSnapshot.accelerometer.value} />
      </Section>
      <Section title={`Gyroscope · ${rawSnapshot.gyroscope.hz} Hz`} hint="rad/s (still: ≈ 0)">
        <VectorRows v={rawSnapshot.gyroscope.value} digits={3} />
      </Section>
      <Section title={`Magnetometer · ${rawSnapshot.magnetometer.hz} Hz`} hint="µT">
        <VectorRows v={rawSnapshot.magnetometer.value} digits={1} />
      </Section>
    </ScrollView>
  );
}

function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

const formatEnu = (v: { east: number; north: number; up: number }) =>
  `(${v.east.toFixed(2)}, ${v.north.toFixed(2)}, ${v.up.toFixed(2)})`;
