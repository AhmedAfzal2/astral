import { Observer } from "astronomy-engine";
import { useDerivedValue, useSharedValue } from "react-native-reanimated";
import { cameraFromAzAltWorklet, cameraToJ2000Worklet } from "../utils/camera";
import { useTimeSimulation } from "./useTimeSimulation";

const INITIAL_AZ = 180;
const INITIAL_ALT = 35;
const INITIAL_FOV = 65;

// throughout this, the camera is stored in 3 different forms
// az, alt, fov - this is simplest to work with during panning and most meaningful
// f r u vectors in ENU space - works directly with the sensor rotation matrix
// f r u vectors in EQJ space - simple multiplication with stars for accurate projection
export default function useCamera(observer: Observer) {
  const { latitude, longitude } = observer;
  const az = useSharedValue(INITIAL_AZ);
  const alt = useSharedValue(INITIAL_ALT);
  const fov = useSharedValue(INITIAL_FOV);
  const currentTime = useSharedValue(() => Date.now());

  const timeSim = useTimeSimulation(currentTime, fov);

  const enuPanCamera = useDerivedValue(() =>
    cameraFromAzAltWorklet({ az: az.get(), alt: alt.get(), fov: fov.get() }),
  );
  const eqjCamera = useDerivedValue(() =>
    cameraToJ2000Worklet(
      enuPanCamera.get(),
      currentTime.get(),
      latitude,
      longitude,
    ),
  );

  return { eqjCamera, az, alt, fov };
}
