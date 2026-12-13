import { Observer } from "astronomy-engine";
import { useCallback, useState } from "react";
import { useDerivedValue, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useRotationMatrix } from "../../sensors";
import {
  azAltFromCameraWorklet,
  cameraFromAzAltWorklet,
  cameraToJ2000Worklet,
} from "../utils/camera";
import { useTimeSimulation } from "./useTimeSimulation";

const INITIAL_AZ = 180;
const INITIAL_ALT = 35;
const INITIAL_FOV = 65;

export default function useCamera(observer: Observer) {
  const { latitude, longitude } = observer;
  const az = useSharedValue(INITIAL_AZ);
  const alt = useSharedValue(INITIAL_ALT);
  const fov = useSharedValue(INITIAL_FOV);
  const currentTime = useSharedValue(() => Date.now());

  const timeSim = useTimeSimulation(currentTime, fov);

  const sensorsOnSV = useSharedValue(false);
  const [sensorsOn, setSensorsOn] = useState(false);

  const sensors = useRotationMatrix(sensorsOn);
  const enuSensorCamera = sensors.matrix;

  const disableSensorsState = useCallback(() => {
    setSensorsOn(false);
  }, []);

  const panStart = useCallback(() => {
    "worklet";
    if (!sensorsOnSV.get()) return;
    const sensorCamera = enuSensorCamera.get();
    if (sensorCamera && sensorCamera.f) {
      const azAlt = azAltFromCameraWorklet(sensorCamera);
      az.set(azAlt.az);
      alt.set(azAlt.alt);
    }
    sensorsOnSV.set(false);
    scheduleOnRN(disableSensorsState);
  }, [alt, az, disableSensorsState, enuSensorCamera, sensorsOnSV]);

  const toggleSensors = useCallback(() => {
    setSensorsOn((prev) => {
      const next = !prev;
      if (!next) panStart();
      sensorsOnSV.set(next);
      return next;
    });
  }, [sensorsOnSV, panStart]);

  const eqjCamera = useDerivedValue(() => {
    const activeEnu =
      (sensorsOnSV.get() ? enuSensorCamera.get() : null) ??
      cameraFromAzAltWorklet({ az: az.get(), alt: alt.get(), fov: fov.get() });

    return cameraToJ2000Worklet(
      activeEnu,
      currentTime.get(),
      latitude,
      longitude,
    );
  }, [latitude, longitude]);

  return {
    eqjCamera,
    az,
    alt,
    fov,
    sensorsOn,
    sensorAvailable: sensors.isAvailable,
    toggleSensors,
    panStart,
    timeSim,
  };
}
