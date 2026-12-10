// Moved unchanged from src/app/index.tsx (Ahmed's star map) so it has its own tab.
// Ahmed owns this screen: it can later move into src/features/framing/ with a thin route here.
import {
  Canvas,
  Line,
  Path,
  Skia,
  Text as SkiaText,
  matchFont,
} from "@shopify/react-native-skia";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useIsFocused } from "expo-router";
import { Pressable, Text, View, useWindowDimensions } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";

import usePanning from "@/features/framing/hooks/usePanning";
import useProjectedStars from "@/features/framing/hooks/useProjectedStars";
import useSkyVectors from "@/features/framing/hooks/useSkyVectors";
import {
  getCachedCatalog,
  loadStarCatalog,
} from "@/features/framing/starReader";
import { CameraFrame, StarCatalog } from "@/features/framing/types";
import {
  MAX_FOV,
  azAltFromCamera,
  cameraFromAzAlt,
} from "@/features/framing/utils";
import {
  type RotationMatrix,
  useRotationMatrix,
} from "@/features/framing/sensors";

const DEG2RAD = Math.PI / 180;

const EMPTY_FLOAT32 = new Float32Array(0);
const TINT_COLORS = ["#9bb0ff", "#cad7ff", "#f8f7ff", "#ffe2a8", "#ffb27a"];

// Compute magnitude cutoff based on current FOV
// Wide (90°) -> shows up to mag 4.2 | Zoomed in (<=15°) -> shows up to mag 6.5
function getMagnitudeLimit(fovDeg: number): number {
  const t = Math.max(0, Math.min(1, (MAX_FOV - fovDeg) / (MAX_FOV - 15)));
  return 4.2 + t * (6.5 - 4.2);
}

export default function FramingTestScreen() {
  const windowSize = useWindowDimensions();
  // Measured canvas size: the window size also counts the status bar and system bars
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { width, height } = size;

  const [catalog, setCatalog] = useState<StarCatalog | null>(() =>
    getCachedCatalog(),
  );

  // for an edge case where the user opens directly into the framing screen
  useEffect(() => {
    if (!catalog) {
      loadStarCatalog().then(setCatalog);
    }
  }, [catalog]);

  const [cameraFrame, setCameraFrame] = useState<CameraFrame>({
    az: 180,
    alt: 35,
    fov: 65,
  });
  const { az, alt, fov } = cameraFrame;

  // Default observer coordinates (Islamabad: ~33.68° N, 73.05° E)
  const observerLat = 33.6844 * DEG2RAD;
  const observerLon = 73.0479;

  const onCameraFrame = useCallback(
    (nextAz: number, nextAlt: number, nextFov: number) => {
      setCameraFrame({
        az: nextAz,
        alt: nextAlt,
        fov: nextFov,
      });
    },
    [],
  );
  const [sensorsOn, setSensorsOn] = useState(true);
  const isFocused = useIsFocused();
  const sensors = useRotationMatrix({ enabled: isFocused });
  const [liveCamera, setLiveCamera] = useState<RotationMatrix | null>(null);

  // Redraw in step with the screen refresh, only when a new sensor sample has arrived
  useEffect(() => {
    if (!sensorsOn || !isFocused) return;
    let frameId = 0;
    let lastTimestamp = 0;
    const onFrame = () => {
      const latest = sensors.matrix.current;
      if (latest && latest.timestamp !== lastTimestamp) {
        lastTimestamp = latest.timestamp;
        setLiveCamera(latest);
      }
      frameId = requestAnimationFrame(onFrame);
    };
    frameId = requestAnimationFrame(onFrame);
    return () => cancelAnimationFrame(frameId);
  }, [sensorsOn, isFocused, sensors.matrix]);

  const sensorCamera = sensorsOn ? liveCamera : null;

  // Dragging switches to manual, starting from where the sensors were pointing
  const onPanStart = useCallback((startAz: number, startAlt: number) => {
    setCameraFrame((frame) => ({ ...frame, az: startAz, alt: startAlt }));
    setSensorsOn(false);
  }, []);
  const { gesture, zoomBy, syncView } = usePanning(
    width || windowSize.width,
    onCameraFrame,
    onPanStart,
  );

  const sensorView = useMemo(
    () => (sensorCamera ? azAltFromCamera(sensorCamera) : null),
    [sensorCamera],
  );
  useEffect(() => {
    if (sensorView) syncView(sensorView.az, sensorView.alt);
  }, [sensorView, syncView]);

  const manualCamera = useMemo(() => cameraFromAzAlt(az, alt), [az, alt]);
  const camera = sensorCamera ?? manualCamera;
  const view = sensorView ?? { az, alt };

  const skyVectors = useSkyVectors(
    catalog?.ras ?? EMPTY_FLOAT32,
    catalog?.decs ?? EMPTY_FLOAT32,
    observerLat,
    observerLon,
  );

  const maxMag = getMagnitudeLimit(fov);

  // Project visible stars onto the 2D screen whenever camera angles or FOV change
  const projectedStars = useProjectedStars(
    skyVectors,
    catalog?.mags ?? EMPTY_FLOAT32,
    camera,
    fov,
    width,
    height,
    maxMag,
  );

  const labelFont = useMemo(
    () => matchFont({ fontFamily: "sans-serif", fontSize: 11 }),
    [],
  );

  // Reveal fainter star labels progressively as you zoom in
  const labelMagLimit = fov > 50 ? 1.8 : fov > 25 ? 2.8 : 3.8;

  const { starPaths, labelStars } = useMemo(() => {
    if (!catalog) {
      return { starPaths: [], labelStars: [] };
    }

    const { count, indices, xs, ys, radii } = projectedStars;
    const builders = TINT_COLORS.map(() => Skia.PathBuilder.Make());
    const labels: { index: number; x: number; y: number; text: string }[] = [];

    for (let k = 0; k < count; k++) {
      const i = indices[k];
      const r = radii[k];
      const x = xs[k];
      const y = ys[k];

      builders[catalog.tints[i]].addCircle(x, y, r);

      if (catalog.mags[i] < labelMagLimit) {
        const text = catalog.getName(i);
        if (text) {
          labels.push({
            index: i,
            x: x + r + 4,
            y: y + 4,
            text,
          });
        }
      }
    }

    return {
      starPaths: builders.map((b) => b.build()),
      labelStars: labels,
    };
  }, [projectedStars, catalog, labelMagLimit]);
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
      <GestureDetector gesture={gesture}>
        <View
          className="flex-1"
          onLayout={(e) =>
            setSize({
              width: e.nativeEvent.layout.width,
              height: e.nativeEvent.layout.height,
            })
          }
        >
          <Canvas style={{ flex: 1 }}>
            {starPaths.map((path, tint) => (
              <Path key={tint} path={path} color={TINT_COLORS[tint]} />
            ))}
            {labelStars.map((star) => (
              <SkiaText
                key={star.index}
                x={star.x}
                y={star.y}
                text={star.text}
                font={labelFont}
                color="rgba(248, 113, 113, 0.75)"
              />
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
              AZ: {view.az.toFixed(1)}° | ALT: {view.alt.toFixed(1)}°
            </Text>
            <Text className="text-red-500 font-mono text-xs">
              FOV: {fov.toFixed(0)}° | Mag ≤ {maxMag.toFixed(1)}
            </Text>
          </View>
          <Pressable
            onPress={() => setSensorsOn((on) => !on)}
            className="absolute left-4 bottom-16 h-10 px-3 bg-zinc-950/90 border border-red-950 rounded-lg items-center justify-center"
          >
            <Text className="text-red-400 text-xs font-bold">
              {!sensorsOn
                ? "○ Sensors off"
                : sensors.status === "ready"
                  ? "◉ Sensors on"
                  : `◉ Sensors ${sensors.status}`}
            </Text>
          </Pressable>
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
