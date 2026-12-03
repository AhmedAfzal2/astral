import {
  Canvas,
  Circle,
  Line,
  Text as SkiaText,
  matchFont,
} from "@shopify/react-native-skia";
import React, { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import rawStars from "@/assets/catalogs/stars_catalog.json";
import usePanning from "@/features/framing/hooks/usePanResponder";
import useProjectedStars from "@/features/framing/hooks/useProjectedStars";
import useSkyVectors from "@/features/framing/hooks/useSkyVectors";
import { StarRecord } from "@/features/framing/types";
import { MAX_FOV } from "@/features/framing/utils";

const DEG2RAD = Math.PI / 180;

// Compute magnitude cutoff based on current FOV
// Wide (90°) -> shows up to mag 4.2 | Zoomed in (<=15°) -> shows up to mag 6.5
function getMagnitudeLimit(fovDeg: number): number {
  const t = Math.max(0, Math.min(1, (MAX_FOV - fovDeg) / (MAX_FOV - 15)));
  return 4.2 + t * (6.5 - 4.2);
}

export default function FramingTestScreen() {
  const { width, height } = useWindowDimensions();

  const [cameraFrame, setCameraFrame] = useState({
    azDeg: 180,
    altDeg: 35,
    fovDeg: 65,
  });
  const { azDeg, altDeg, fovDeg } = cameraFrame;

  // Default observer coordinates (Islamabad: ~33.68° N, 73.05° E)
  const observerLat = 33.6844 * DEG2RAD;
  const observerLon = 73.0479;

  const onCameraFrame = useCallback(
    (nextAzDeg: number, nextAltDeg: number, nextFovDeg: number) => {
      setCameraFrame({
        azDeg: nextAzDeg,
        altDeg: nextAltDeg,
        fovDeg: nextFovDeg,
      });
    },
    [],
  );
  const { gesture, zoomBy } = usePanning(width, onCameraFrame);

  const skyVectors = useSkyVectors(
    rawStars as StarRecord[],
    observerLat,
    observerLon,
  );

  const maxMag = getMagnitudeLimit(fovDeg);

  // Project visible stars onto the 2D screen whenever camera angles or FOV change
  const projectedStars = useProjectedStars(
    skyVectors,
    azDeg,
    altDeg,
    fovDeg,
    width,
    height,
    maxMag,
  );

  const labelFont = useMemo(
    () => matchFont({ fontFamily: "sans-serif", fontSize: 11 }),
    [],
  );

  // Reveal fainter star labels progressively as you zoom in
  const labelMagLimit = fovDeg > 50 ? 1.8 : fovDeg > 25 ? 2.8 : 3.8;

  // Sample DSLR FOV overlay box (180mm lens on APS-C sensor -> ~7.1° x 4.7°)
  // const focalPx = width / 2 / Math.tan((fovDeg * DEG2RAD) / 2);
  // const boxW = 2 * focalPx * Math.tan((7.1 * DEG2RAD) / 2);
  // const boxH = 2 * focalPx * Math.tan((4.7 * DEG2RAD) / 2);

  return (
    <SafeAreaView className="flex-1 bg-black" edges={["top"]}>
      <GestureDetector gesture={gesture}>
        <View className="flex-1">
          <Canvas style={{ flex: 1 }}>
            {projectedStars.map((star) => (
              <React.Fragment key={star.id}>
                <Circle
                  cx={star.x}
                  cy={star.y}
                  r={star.radius}
                  color={star.color}
                />
                {star.name && star.mag < labelMagLimit && (
                  <SkiaText
                    x={star.x + star.radius + 4}
                    y={star.y + 4}
                    text={star.name}
                    font={labelFont}
                    color="rgba(248, 113, 113, 0.75)"
                  />
                )}
              </React.Fragment>
            ))}
            {/* Center Crosshair */}
            <Line
              p1={{ x: width / 2 - 10, y: height / 2 }}
              p2={{ x: width / 2 + 10, y: height / 2 }}
              color="rgba(239, 68, 68, 0.6)"
              strokeWidth={1}
            />
            <Line
              p1={{ x: width / 2, y: height / 2 - 10 }}
              p2={{ x: width / 2, y: height / 2 + 10 }}
              color="rgba(239, 68, 68, 0.6)"
              strokeWidth={1}
            />
            {/* Simulated 180mm APS-C Framing Box */}
            {/* <Rect
              x={(width - boxW) / 2}
              y={(height - boxH) / 2}
              width={boxW}
              height={boxH}
              style="stroke"
              strokeWidth={1.5}
              color="rgba(239, 68, 68, 0.8)"
            /> */}
          </Canvas>
          {/* Minimal Night-Vision HUD */}
          <View className="absolute top-4 left-4 right-4 flex-row justify-between bg-zinc-950/85 border border-red-950 px-3 py-2 rounded-lg">
            <Text className="text-red-400 font-mono text-xs">
              AZ: {azDeg.toFixed(1)}° | ALT: {altDeg.toFixed(1)}°
            </Text>
            <Text className="text-red-500 font-mono text-xs">
              FOV: {fovDeg.toFixed(0)}° | Mag ≤ {maxMag.toFixed(1)}
            </Text>
          </View>
          {/* Quick +/- Zoom Controls (alongside 2-finger pinch) */}
          <View className="absolute right-4 bottom-16 gap-2">
            <Pressable
              onPress={() => zoomBy(0.75)}
              className="w-10 h-10 bg-zinc-950/90 border border-red-950 rounded-lg items-center justify-center"
            >
              <Text className="text-red-400 text-lg font-bold">+</Text>
            </Pressable>
            <Pressable
              onPress={() => zoomBy(1 / 0.75)}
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
