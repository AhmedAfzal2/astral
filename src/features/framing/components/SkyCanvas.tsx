// features/framing/components/SkyCanvas.tsx
import { Canvas, Path, Picture } from "@shopify/react-native-skia";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SharedValue } from "react-native-reanimated";
import useSkyPaths from "../camera/hooks/useSkyPaths";
import { EqjCameraBasis } from "../camera/types";
import { StarCatalog, StarTiles } from "../catalog/starReader";

const TINT_COLORS = ["#9bb0ff", "#cad7ff", "#f8f7ff", "#ffe2a8", "#ffb27a"];

interface SkyCanvasProps {
  catalog: StarCatalog | null;
  tiles: StarTiles | null;
  eqjCamera: SharedValue<EqjCameraBasis>;
  fov: SharedValue<number>;
}

export function SkyCanvas({ catalog, tiles, eqjCamera, fov }: SkyCanvasProps) {
  const [fps, setFps] = useState(0);
  const { constellationPath, starPaths, labelPicture } = useSkyPaths(
    catalog,
    tiles,
    eqjCamera,
    fov,
    setFps,
  );

  return (
    <View style={StyleSheet.absoluteFill}>
      <Text className="absolute top-40 right-4 z-10 text-red-50">
        {fps} FPS
      </Text>
      <Canvas style={StyleSheet.absoluteFill}>
        <Picture picture={labelPicture} />
        <Path
          path={constellationPath}
          color="rgba(130, 170, 255, 0.28)"
          style="stroke"
          strokeWidth={1}
        />
        {starPaths.map((starPath, idx) => (
          <Path
            key={TINT_COLORS[idx]}
            path={starPath}
            color={TINT_COLORS[idx]}
            style="fill"
          />
        ))}
      </Canvas>
    </View>
  );
}
