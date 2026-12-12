import { Observer } from "astronomy-engine";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import useCamera from "../camera/hooks/useCamera";
import useCameraGestures from "../camera/hooks/useCameraGestures";
import useStarCatalog from "../catalog/useStarCatalog";
import { SkyCanvas } from "./SkyCanvas";
import { PolarScopeButton } from "@/features/polar";
import { useSharedValue } from "react-native-reanimated";

const observer = new Observer(33.645, 72.9917, 0);

export default function FramingScreen() {
  const dims = useWindowDimensions();

  const catalog = useStarCatalog();

  const { eqjCamera, az, alt, fov } = useCamera(observer);

  const { gesture } = useCameraGestures({
    az,
    alt,
    fov,
    screenHeight: dims.height,
    screenWidth: dims.width,
  });

  return (
    <View className="flex bg-black" style={StyleSheet.absoluteFill}>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill}>
          <SkyCanvas catalog={catalog} eqjCamera={eqjCamera} fov={fov} />
        </View>
      </GestureDetector>
      <PolarScopeButton />
    </View>
  );
}
