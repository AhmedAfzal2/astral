import { PolarScopeButton } from "@/features/polar";
import { Observer } from "astronomy-engine";
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import useCamera from "../camera/hooks/useCamera";
import useCameraGestures from "../camera/hooks/useCameraGestures";
import useStarCatalog from "../catalog/useStarCatalog";
import { SkyCanvas } from "./SkyCanvas";

const observer = new Observer(33.645, 72.9917, 0);

export default function FramingScreen() {
  const dims = useWindowDimensions();

  const { catalog, tiles } = useStarCatalog();

  const { eqjCamera, az, alt, fov, toggleSensors, panStart } =
    useCamera(observer);

  const { gesture } = useCameraGestures({
    az,
    alt,
    fov,
    screenHeight: dims.height,
    screenWidth: dims.width,
    onManualPanStart: panStart,
  });

  return (
    <View className="flex bg-black" style={StyleSheet.absoluteFill}>
      <View className="absolute bottom-4 left-4 z-10 gap-2">
        <PolarScopeButton />
        <Pressable
          className="p-2 rounded-md border border-maroon flex-row flex items-center justify-center gap-2 bg-maroon/50 active:bg-maroon/80"
          onPress={() => toggleSensors()}
        >
          <Text className="text-red-500">Toggle Sensors</Text>
        </Pressable>
      </View>
      <GestureDetector gesture={gesture}>
        <View style={StyleSheet.absoluteFill}>
          <SkyCanvas catalog={catalog} tiles={tiles} eqjCamera={eqjCamera} fov={fov} />
        </View>
      </GestureDetector>
    </View>
  );
}
