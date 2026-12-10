import { useIsFocused } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import FpsCounter from "@/features/framing/components/FpsCounter";
import FramingCanvas from "@/features/framing/components/FramingCanvas";
import useCamera from "@/features/framing/hooks/useCamera";
import useProjectedStars from "@/features/framing/hooks/useProjectedStars";
import useStarCatalog from "@/features/framing/hooks/useStarCatalog";
import useStarPaths from "@/features/framing/hooks/useStarPaths";
import { Observer } from "astronomy-engine";

const EMPTY_FLOAT32 = new Float32Array(0);
const EMPTY_UINT8 = new Uint8Array(0);

const observer = new Observer(33.645, 72.9917, 0);

export default function FramingTestScreen() {
  const windowSize = useWindowDimensions();
  // Measured canvas size: the window size also counts the status bar and system bars
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;

  const catalog = useStarCatalog();

  const isFocused = useIsFocused();
  const cam = useCamera(windowSize.width, observer, isFocused);

  // Project visible stars onto the 2D screen whenever camera angles or FOV change
  const projectedStars = useProjectedStars(
    catalog?.skyVectors ?? {
      easts: EMPTY_FLOAT32,
      norths: EMPTY_FLOAT32,
      ups: EMPTY_FLOAT32,
    },
    catalog?.mags ?? EMPTY_FLOAT32,
    catalog?.isConstellationStar ?? EMPTY_UINT8,
    cam.eqjCamera,
    cam.fov,
    width,
    height,
    cam.maxMag,
  );

  // Reveal fainter star labels progressively as you zoom in
  const labelMagLimit = cam.fov > 50 ? 1.8 : cam.fov > 25 ? 2.8 : 3.8;

  const {
    starPaths,
    constellationPath,
    canvasRevision,
    labelStars,
  } = useStarPaths(catalog, projectedStars, labelMagLimit);
  // Sample DSLR FOV overlay box (180mm lens on APS-C sensor -> ~7.1° x 4.7°)
  // const focalPx = width / 2 / Math.tan((fovDeg * DEG2RAD) / 2);
  // const boxW = 2 * focalPx * Math.tan((7.1 * DEG2RAD) / 2);
  // const boxH = 2 * focalPx * Math.tan((4.7 * DEG2RAD) / 2);

  if (!catalog)
    return (
      <View className="flex items-center justify-center h-full w-full">
        <Text>Loading</Text>
      </View>
    );

  return (
    <SafeAreaView className="flex-1 bg-black" edges={["top"]}>
      <GestureDetector gesture={cam.gesture}>
        <View
          className="flex-1"
          onLayout={(e) =>
            setSize({
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            })
          }
        >
          <FramingCanvas
            width={width}
            height={height}
            starPaths={starPaths}
            constellationPath={constellationPath}
            labelStars={labelStars}
          />
          {/* Minimal Night-Vision HUD */}
          <View className="absolute top-4 left-4 right-4 flex-row justify-between bg-zinc-950/85 border border-red-950 px-3 py-2 rounded-lg">
            <Text className="text-red-400 font-mono text-xs">
              AZ: {cam.readout.view.az.toFixed(1)}° | ALT:{" "}
              {cam.readout.view.alt.toFixed(1)}°
            </Text>
            <View className="items-end">
              <Text className="text-red-500 font-mono text-xs">
                FOV: {cam.readout.fov.toFixed(0)}° | Mag ≤{" "}
                {cam.readout.maxMag.toFixed(1)}
              </Text>
              <FpsCounter
                active={isFocused}
                canvasRevision={canvasRevision}
              />
            </View>
          </View>
          <Pressable
            onPress={() => cam.toggleSensors()}
            className="absolute left-4 bottom-16 h-10 px-3 bg-zinc-950/90 border border-red-950 rounded-lg items-center justify-center"
          >
            <Text className="text-red-400 text-xs font-bold">
              {!cam.sensorsOn
                ? "○ Sensors off"
                : cam.sensorStatus === "ready"
                  ? "◉ Sensors on"
                  : `◉ Sensors ${cam.sensorStatus}`}
            </Text>
          </Pressable>
          {/* Quick +/- Zoom Controls (alongside 2-finger pinch) */}
          <View className="absolute right-4 bottom-16 gap-2">
            <Pressable
              onPress={() => cam.zoomBy(0.75)}
              className="w-10 h-10 bg-zinc-950/90 border border-red-950 rounded-lg items-center justify-center"
            >
              <Text className="text-red-400 text-lg font-bold">+</Text>
            </Pressable>
            <Pressable
              onPress={() => cam.zoomBy(1 / 0.75)}
              className="w-10 h-10 bg-zinc-950/90 border border-red-950 rounded-lg items-center justify-center"
            >
              <Text className="text-red-400 text-lg font-bold">−</Text>
            </Pressable>
          </View>
          <View className="absolute bottom-6 left-4 right-4 items-center">
            <Text className="text-zinc-500 text-xs">
              Drag to pan • Pinch or +/- to zoom • Red box = 180mm APS-C
            </Text>
          </View>
        </View>
      </GestureDetector>
    </SafeAreaView>
  );
}
