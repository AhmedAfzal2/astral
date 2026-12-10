import { Observer } from "astronomy-engine";
import { useCallback, useEffect, useState } from "react";
import { useSharedValue } from "react-native-reanimated";

import usePanning from "@/features/framing/hooks/usePanning";
import {
  type RotationMatrix,
  useRotationMatrix,
} from "@/features/framing/sensors";
import type {
  CameraBasis,
  CameraFrame,
  EqjCameraBasis,
} from "@/features/framing/types";
import {
  MAX_FOV,
  azAltFromCamera,
  cameraFromAzAlt,
  cameraToJ2000,
} from "@/features/framing/utils";

const INITIAL_CAMERA_FRAME: CameraFrame = {
  az: 180,
  alt: 35,
  fov: 65,
};
const SCENE_SNAPSHOT_INTERVAL_MS = 1000 / 120;
const READOUT_INTERVAL_MS = 100;

function getMagnitudeLimit(fovDeg: number): number {
  const t = Math.max(0, Math.min(1, (MAX_FOV - fovDeg) / (MAX_FOV - 15)));
  return 4.2 + t * (6.5 - 4.2);
}

interface CameraSnapshot {
  eqjCamera: EqjCameraBasis;
  fov: number;
  maxMag: number;
}

interface CameraReadout {
  view: { az: number; alt: number };
  fov: number;
  maxMag: number;
}

interface CameraValues extends CameraReadout {
  camera: CameraBasis;
}

export default function useCamera(
  viewportWidth: number,
  observer: Observer,
  isFocused: boolean,
  timeSpeed = 1,
) {
  const cameraFrame = useSharedValue(INITIAL_CAMERA_FRAME);
  const liveCamera = useSharedValue<RotationMatrix | null>(null);
  const date = useSharedValue(() => Date.now());
  const [sensorsOn, setSensorsOn] = useState(true);
  const sensors = useRotationMatrix({ enabled: isFocused });
  const [snapshot, setSnapshot] = useState<CameraSnapshot>(() => ({
    eqjCamera: cameraToJ2000(
      cameraFromAzAlt(INITIAL_CAMERA_FRAME.az, INITIAL_CAMERA_FRAME.alt),
      new Date(),
      observer,
    ),
    fov: INITIAL_CAMERA_FRAME.fov,
    maxMag: getMagnitudeLimit(INITIAL_CAMERA_FRAME.fov),
  }));
  const [readout, setReadout] = useState<CameraReadout>({
    view: { az: INITIAL_CAMERA_FRAME.az, alt: INITIAL_CAMERA_FRAME.alt },
    fov: INITIAL_CAMERA_FRAME.fov,
    maxMag: getMagnitudeLimit(INITIAL_CAMERA_FRAME.fov),
  });

  const onCameraFrame = useCallback(
    (az: number, alt: number, fov: number) => cameraFrame.set({ az, alt, fov }),
    [cameraFrame],
  );

  const onPanStart = useCallback(
    (az: number, alt: number) => {
      cameraFrame.set((frame) => ({ ...frame, az, alt }));
      setSensorsOn(false);
    },
    [cameraFrame],
  );

  const { gesture, zoomBy, syncView } = usePanning(
    viewportWidth,
    onCameraFrame,
    onPanStart,
  );

  const getCameraValues = useCallback((): CameraValues => {
    const frame = cameraFrame.get();
    const sensorCamera = sensorsOn ? liveCamera.get() : null;
    const sensorView = sensorCamera ? azAltFromCamera(sensorCamera) : null;
    const activeCamera = sensorCamera ?? cameraFromAzAlt(frame.az, frame.alt);

    return {
      camera: activeCamera,
      view: sensorView ?? { az: frame.az, alt: frame.alt },
      fov: frame.fov,
      maxMag: getMagnitudeLimit(frame.fov),
    };
  }, [cameraFrame, liveCamera, sensorsOn]);

  const publishSnapshot = useCallback(() => {
    const values = getCameraValues();
    setSnapshot({
      eqjCamera: cameraToJ2000(values.camera, new Date(date.get()), observer),
      fov: values.fov,
      maxMag: values.maxMag,
    });
  }, [date, getCameraValues, observer]);

  const publishReadout = useCallback(() => {
    const { view, fov, maxMag } = getCameraValues();
    setReadout({ view, fov, maxMag });
  }, [getCameraValues]);

  // Keep the simulated time and latest sensor pose off React state.
  useEffect(() => {
    if (!isFocused) return;

    let frameId = 0;
    let lastSensorTs = 0;
    let lastPerf = performance.now();
    let simTimeMs = date.get();

    const onFrame = (now: number) => {
      const dt = now - lastPerf;
      lastPerf = now;
      simTimeMs += dt * timeSpeed;
      date.set(simTimeMs);

      if (sensorsOn) {
        const latest = sensors.matrix.current;
        if (latest && latest.timestamp !== lastSensorTs) {
          lastSensorTs = latest.timestamp;
          liveCamera.set(latest);
          const view = azAltFromCamera(latest);
          syncView(view.az, view.alt);
        }
      }

      frameId = requestAnimationFrame(onFrame);
    };

    frameId = requestAnimationFrame(onFrame);
    return () => cancelAnimationFrame(frameId);
  }, [
    date,
    isFocused,
    liveCamera,
    sensors.matrix,
    sensorsOn,
    syncView,
    timeSpeed,
  ]);

  useEffect(() => {
    if (!isFocused) return;
    const intervalId = setInterval(publishSnapshot, SCENE_SNAPSHOT_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [isFocused, publishSnapshot]);

  useEffect(() => {
    if (!isFocused) return;
    const intervalId = setInterval(publishReadout, READOUT_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, [isFocused, publishReadout]);

  const toggleSensors = useCallback(() => setSensorsOn((on) => !on), []);

  return {
    ...snapshot,
    readout,
    gesture,
    zoomBy,
    cameraFrame,
    liveCamera,
    date,
    sensorsOn,
    sensorStatus: sensors.status,
    toggleSensors,
  };
}
