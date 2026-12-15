// features/framing/components/SkyCanvas.tsx
import {
  Atlas,
  Canvas,
  FilterMode,
  MipmapMode,
  Path,
  Picture,
} from "@shopify/react-native-skia";
import { memo, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SharedValue } from "react-native-reanimated";
import useSkyPaths from "../camera/hooks/useSkyPaths";
import { EqjCameraBasis } from "../camera/types";
import { createStarSheet } from "../camera/utils/starSheet";
import { StarCatalog, StarTiles } from "../catalog/starReader";

// Stars are drawn much smaller than their sprite, so mipmaps keep them from shimmering
const STAR_SAMPLING = { filter: FilterMode.Linear, mipmap: MipmapMode.Linear };

type SkyLayersProps = ReturnType<typeof useSkyPaths>;

/**
 * Memoized so it renders once. Every render makes Skia re-read all the shared values
 * from the JS thread, which means copying thousands of star transforms.
 */
const SkyLayers = memo(function SkyLayers({
  constellationPath,
  starTransforms,
  starSprites,
  labelPicture,
}: SkyLayersProps) {
  const [starSheet] = useState(createStarSheet);

  return (
    <Canvas style={StyleSheet.absoluteFill}>
      <Picture picture={labelPicture} />
      <Path
        path={constellationPath}
        color="rgba(130, 170, 255, 0.28)"
        style="stroke"
        strokeWidth={1}
      />
      <Atlas
        image={starSheet}
        sprites={starSprites}
        transforms={starTransforms}
        sampling={STAR_SAMPLING}
        blendMode="plus"
      />
    </Canvas>
  );
});

interface SkyCanvasProps {
  catalog: StarCatalog | null;
  tiles: StarTiles | null;
  eqjCamera: SharedValue<EqjCameraBasis>;
  fov: SharedValue<number>;
}

export function SkyCanvas({ catalog, tiles, eqjCamera, fov }: SkyCanvasProps) {
  const [fps, setFps] = useState(0);

  // Hold the stars back until the canvas has mounted. While mounting, Skia reads the
  // sprites and transforms one after the other, and it throws if a new frame lands in
  // between and changes their length. While there are no stars, both stay empty.
  const [canvasReady, setCanvasReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setCanvasReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const layers = useSkyPaths(
    canvasReady ? catalog : null,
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
      <SkyLayers {...layers} />
    </View>
  );
}
