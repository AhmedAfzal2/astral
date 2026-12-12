import { useWindowDimensions } from "react-native";
import { SharedValue, useDerivedValue } from "react-native-reanimated";
import { EqjCameraBasis, StarCatalog } from "../../types";
import { buildPathsWorklet } from "../utils/projection";

export function useSkyPaths(
  catalog: StarCatalog | null,
  eqjCamera: SharedValue<EqjCameraBasis>,
  fov: SharedValue<number>,
) {
  const { width, height } = useWindowDimensions();

  // Runs 100% on the UI thread whenever eqjCamera or fov changes
  const skyData = useDerivedValue(() => {
    return buildPathsWorklet(
      catalog,
      eqjCamera.value,
      fov.value,
      width,
      height,
    );
  }, [catalog, width, height]);

  // Individual DerivedValues so Skia <Path> components bind directly on the GPU/UI thread
  const constellationPath = useDerivedValue(
    () => skyData.value.constellationPath,
  );
  const starPath0 = useDerivedValue(() => skyData.value.starPaths[0]);
  const starPath1 = useDerivedValue(() => skyData.value.starPaths[1]);
  const starPath2 = useDerivedValue(() => skyData.value.starPaths[2]);
  const starPath3 = useDerivedValue(() => skyData.value.starPaths[3]);
  const starPath4 = useDerivedValue(() => skyData.value.starPaths[4]);

  return {
    constellationPath,
    starPaths: [starPath0, starPath1, starPath2, starPath3, starPath4],
  };
}
