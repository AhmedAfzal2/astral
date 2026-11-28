import {
  Canvas,
  Circle,
  Line,
  Rect,
  Text as SkiaText,
  matchFont,
} from "@shopify/react-native-skia";
import React, { useMemo, useRef, useState } from "react";
import {
  PanResponder,
  Pressable,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

// Update path to wherever you saved your merged JSON
import rawStars from "../../assets/catalogs/stars_catalog.json";

interface StarRecord {
  i: number;
  n?: string;
  r: number; // Right Ascension
  d: number; // Declination
  b: number; // Apparent visual magnitude
  K?: { r: number; g: number; b: number };
}

interface ProjectedStar {
  id: number;
  name?: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  mag: number;
}

const DEG2RAD = Math.PI / 180;
const MIN_FOV = 5; // Deep telephoto zoom
const MAX_FOV = 90; // Wide sky zoom

// Compute magnitude cutoff based on current FOV
// Wide (90°) -> shows up to mag 4.2 | Zoomed in (<=15°) -> shows up to mag 6.5
function getMagnitudeLimit(fovDeg: number): number {
  const t = Math.max(0, Math.min(1, (MAX_FOV - fovDeg) / (MAX_FOV - 15)));
  return 4.2 + t * (6.5 - 4.2);
}

// Convert K: { r: 0..1, g: 0..1, b: 0..1 } + zoom-aware fade alpha into rgba()
function formatStarColor(
  rgb: { r: number; g: number; b: number },
  mag: number,
  maxMag: number,
): string {
  // Smooth 0.6-mag fade window near the current visibility cutoff
  const fadeMargin = 0.6;
  const zoomFade = Math.max(0, Math.min(1, (maxMag - mag) / fadeMargin));
  const baseAlpha = Math.max(0.3, Math.min(1, 1.15 - mag * 0.12));
  const alpha = baseAlpha * zoomFade;

  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha.toFixed(2)})`;
}

// Compute approximate Local Sidereal Time (in radians) for observer longitude
function getLocalSiderealTimeRad(date: Date, lonDeg: number): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const gmstDeg = (280.46061837 + 360.98564736629 * d) % 360;
  const lstDeg = (((gmstDeg + lonDeg) % 360) + 360) % 360;
  return lstDeg * DEG2RAD;
}

function getTouchDistance(
  touches: readonly { pageX: number; pageY: number }[],
): number {
  const dx = touches[0].pageX - touches[1].pageX;
  const dy = touches[0].pageY - touches[1].pageY;
  return Math.hypot(dx, dy);
}

export default function FramingTestScreen() {
  const { width, height } = useWindowDimensions();

  // Virtual camera orientation & FOV (degrees)
  const [azDeg, setAzDeg] = useState(180);
  const [altDeg, setAltDeg] = useState(35);
  const [fovDeg, setFovDeg] = useState(65);

  // Refs so PanResponder always reads fresh values without recreating every frame
  const fovRef = useRef(fovDeg);
  fovRef.current = fovDeg;

  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartFovRef = useRef<number>(fovDeg);
  const lastPanRef = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });

  // Default observer coordinates (Islamabad: ~33.68° N, 73.05° E)
  const observerLat = 33.6844 * DEG2RAD;
  const observerLon = 73.0479;

  // Combined 1-finger pan + 2-finger pinch-to-zoom handler
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          lastPanRef.current = { dx: 0, dy: 0 };
          const touches = evt.nativeEvent.touches;
          if (touches.length >= 2) {
            pinchStartDistRef.current = getTouchDistance(touches);
            pinchStartFovRef.current = fovRef.current;
          } else {
            pinchStartDistRef.current = null;
          }
        },
        onPanResponderMove: (evt, gesture) => {
          const touches = evt.nativeEvent.touches;

          // Two-finger pinch zoom
          if (touches.length >= 2) {
            const currentDist = getTouchDistance(touches);
            if (pinchStartDistRef.current === null) {
              pinchStartDistRef.current = currentDist;
              pinchStartFovRef.current = fovRef.current;
            } else if (currentDist > 10) {
              const scale = pinchStartDistRef.current / currentDist;
              const nextFov = Math.max(
                MIN_FOV,
                Math.min(MAX_FOV, pinchStartFovRef.current * scale),
              );
              setFovDeg(nextFov);
            }
            return;
          }

          // Reset pinch tracking if user lifted one finger
          pinchStartDistRef.current = null;

          // Delta movement since last move event, scaled by current FOV
          const deltaX = gesture.dx - lastPanRef.current.dx;
          const deltaY = gesture.dy - lastPanRef.current.dy;
          lastPanRef.current = { dx: gesture.dx, dy: gesture.dy };

          const degPerPixel = fovRef.current / width;
          setAzDeg((prev) => (prev - deltaX * degPerPixel + 360) % 360);
          setAltDeg((prev) =>
            Math.max(-10, Math.min(89, prev + deltaY * degPerPixel)),
          );
        },
        onPanResponderRelease: () => {
          pinchStartDistRef.current = null;
        },
      }),
    [width],
  );

  // Precompute 3D ENU (East-North-Up) unit vectors for all stars once
  const skyVectors = useMemo(() => {
    const stars = rawStars as StarRecord[];
    const lst = getLocalSiderealTimeRad(new Date(), observerLon);

    const sample = stars[0];
    const isDegrees = sample ? Math.abs(sample.d) > 2 || sample.r > 6.3 : false;

    return stars
      .filter((s) => s.b <= 6.5)
      .map((s) => {
        const raRad = isDegrees ? s.r * DEG2RAD : s.r;
        const decRad = isDegrees ? s.d * DEG2RAD : s.d;

        const ha = lst - raRad;
        const sinAlt =
          Math.sin(decRad) * Math.sin(observerLat) +
          Math.cos(decRad) * Math.cos(observerLat) * Math.cos(ha);
        const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

        const y = -Math.sin(ha) * Math.cos(decRad);
        const x =
          Math.cos(observerLat) * Math.sin(decRad) -
          Math.sin(observerLat) * Math.cos(decRad) * Math.cos(ha);
        const az = Math.atan2(y, x);

        const cosAlt = Math.cos(alt);
        return {
          id: s.i,
          name: s.n,
          mag: s.b,
          rgb: {
            r: Math.round((s.K?.r ?? 1) * 255),
            g: Math.round((s.K?.g ?? 1) * 255),
            b: Math.round((s.K?.b ?? 1) * 255),
          },
          vx: cosAlt * Math.sin(az), // East
          vy: cosAlt * Math.cos(az), // North
          vz: Math.sin(alt), // Up
        };
      });
  }, [observerLat, observerLon]);

  const maxMag = getMagnitudeLimit(fovDeg);

  // Project visible stars onto the 2D screen whenever camera angles or FOV change
  const projectedStars = useMemo(() => {
    const az0 = azDeg * DEG2RAD;
    const alt0 = altDeg * DEG2RAD;

    const fx = Math.cos(alt0) * Math.sin(az0);
    const fy = Math.cos(alt0) * Math.cos(az0);
    const fz = Math.sin(alt0);

    const rx = Math.cos(az0);
    const ry = -Math.sin(az0);
    const rz = 0;

    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    const focalPx = width / 2 / Math.tan((fovDeg * DEG2RAD) / 2);
    const cx = width / 2;
    const cy = height / 2;

    // Slight radius boost when zoomed in closely
    const zoomRadiusBoost = Math.max(1, Math.min(1.5, 45 / fovDeg));

    const visible: ProjectedStar[] = [];

    for (let idx = 0; idx < skyVectors.length; idx++) {
      const s = skyVectors[idx];

      // Cull stars dimmer than current zoom threshold before doing projection math
      if (s.mag > maxMag) continue;

      const zCam = s.vx * fx + s.vy * fy + s.vz * fz;
      if (zCam <= 0.1) continue;

      const xCam = s.vx * rx + s.vy * ry + s.vz * rz;
      const yCam = s.vx * ux + s.vy * uy + s.vz * uz;

      const sx = cx + focalPx * (xCam / zCam);
      const sy = cy - focalPx * (yCam / zCam);

      if (sx < -20 || sx > width + 20 || sy < -20 || sy > height + 20) continue;

      const radius = Math.max(
        0.9,
        Math.min(5.5, (6.6 - s.mag) * 0.6 * zoomRadiusBoost),
      );

      visible.push({
        id: s.id,
        name: s.name,
        x: sx,
        y: sy,
        radius,
        color: formatStarColor(s.rgb, s.mag, maxMag),
        mag: s.mag,
      });
    }

    return visible;
  }, [skyVectors, azDeg, altDeg, width, height, fovDeg, maxMag]);

  const labelFont = useMemo(
    () => matchFont({ fontFamily: "sans-serif", fontSize: 11 }),
    [],
  );

  // Reveal fainter star labels progressively as you zoom in
  const labelMagLimit = fovDeg > 50 ? 1.8 : fovDeg > 25 ? 2.8 : 3.8;

  // Sample DSLR FOV overlay box (180mm lens on APS-C sensor -> ~7.1° x 4.7°)
  const focalPx = width / 2 / Math.tan((fovDeg * DEG2RAD) / 2);
  const boxW = 2 * focalPx * Math.tan((7.1 * DEG2RAD) / 2);
  const boxH = 2 * focalPx * Math.tan((4.7 * DEG2RAD) / 2);

  return (
    <SafeAreaView className="flex-1 bg-black" edges={["top"]}>
      <View className="flex-1" {...panResponder.panHandlers}>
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
          <Rect
            x={(width - boxW) / 2}
            y={(height - boxH) / 2}
            width={boxW}
            height={boxH}
            style="stroke"
            strokeWidth={1.5}
            color="rgba(239, 68, 68, 0.8)"
          />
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
            onPress={() => setFovDeg((f) => Math.max(MIN_FOV, f * 0.75))}
            className="w-10 h-10 bg-zinc-950/90 border border-red-950 rounded-lg items-center justify-center"
          >
            <Text className="text-red-400 text-lg font-bold">+</Text>
          </Pressable>
          <Pressable
            onPress={() => setFovDeg((f) => Math.min(MAX_FOV, f / 0.75))}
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
    </SafeAreaView>
  );
}
