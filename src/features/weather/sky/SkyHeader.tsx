import {
  BlurMask,
  Canvas,
  Circle,
  LinearGradient,
  Path,
  Points,
  RadialGradient,
  Rect,
  vec,
} from "@shopify/react-native-skia";
import { type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";

import { useNow } from "@/shared/hooks/useNow";
import { palette, withAlpha } from "@/shared/theme";

import { WEATHER_CONFIG } from "../config";
import { bodyPosition, moonLitPath, ridgePath, starField } from "./geometry";
import { computeSkyState } from "./skyState";
import { skyThemeFor } from "./skyTheme";

type Props = {
  latitude: number;
  longitude: number;
  elevation?: number;
  height?: number;
  /** Fixed time instead of "now" (used by the dev preview screen). */
  date?: Date;
  /** Text and numbers drawn on top of the scene (greeting, prediction). */
  children?: ReactNode;
};

const SUN_R = 22;
const MOON_R = 20;

/**
 * Illustrated landscape whose sky follows the real Sun and Moon for the user's place:
 * night with stars, blue hour, sunrise/sunset glow, golden hour and day.
 * The Moon is drawn in its real phase. Recalculated once a minute; drawing is done by
 * Skia on the GPU, so it stays smooth while scrolling.
 */
export function SkyHeader({ latitude, longitude, elevation = 0, height = 330, date, children }: Props) {
  const now = useNow(WEATHER_CONFIG.skyRefreshMs);
  const when = date ?? now;
  const [width, setWidth] = useState(0);

  const sky = useMemo(
    () => computeSkyState(when, latitude, longitude, elevation),
    [when, latitude, longitude, elevation],
  );
  const theme = useMemo(() => skyThemeFor(sky.sunAlt), [sky.sunAlt]);

  const horizonY = height * 0.6; // where a body at 0° sits (on the far ridge)
  const topY = height * 0.14; // where a body at 90° would sit
  const shapes = useMemo(
    () =>
      width === 0
        ? null
        : {
            far: ridgePath("far", width, height),
            mid: ridgePath("mid", width, height),
            near: ridgePath("near", width, height),
            stars: starField(70, width, height),
          },
    [width, height],
  );

  const sun = bodyPosition(sky.sunAz, sky.sunAlt, latitude, width, horizonY, topY);
  const moon = bodyPosition(sky.moonAz, sky.moonAlt, latitude, width, horizonY, topY);
  const moonPath = moonLitPath(moon.x, moon.y, MOON_R, sky.moonFraction, sun.x >= moon.x);
  const glowY = Math.min(sun.y, horizonY);
  // A thin crescent in daylight is invisible in reality, so don't draw it either.
  const showMoon = sky.moonAlt > -2 && (sky.sunAlt < -6 || sky.moonFraction > 0.25);

  return (
    <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {shapes && (
        <View
          className="absolute inset-0"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Canvas style={{ flex: 1 }}>
            <Rect x={0} y={0} width={width} height={height}>
              <LinearGradient
                start={vec(0, 0)}
                end={vec(0, horizonY)}
                colors={[theme.skyTop, theme.skyMid, theme.skyBottom]}
              />
            </Rect>

            {theme.glow > 0.01 && (
              <Circle cx={sun.x} cy={glowY} r={width * 0.55}>
                <RadialGradient
                  c={vec(sun.x, glowY)}
                  r={width * 0.55}
                  colors={[withAlpha(palette.cream, theme.glow * 0.55), withAlpha(palette.cream, 0)]}
                />
              </Circle>
            )}

            {theme.stars > 0.01 && (
              <>
                <Points
                  points={shapes.stars.small}
                  mode="points"
                  color={withAlpha(palette.cream, 0.6 * theme.stars)}
                  strokeWidth={1.6}
                  strokeCap="round"
                />
                <Points
                  points={shapes.stars.bright}
                  mode="points"
                  color={withAlpha(palette.cream, theme.stars)}
                  strokeWidth={2.6}
                  strokeCap="round"
                />
              </>
            )}

            {sky.sunAlt > -2 && (
              <Circle cx={sun.x} cy={sun.y} r={SUN_R} color={palette.cream}>
                <BlurMask blur={2} style="solid" />
              </Circle>
            )}

            {showMoon && (
              <>
                <Circle cx={moon.x} cy={moon.y} r={MOON_R * 1.6} color={withAlpha(palette.cream, 0.08 * sky.moonFraction)} />
                <Circle cx={moon.x} cy={moon.y} r={MOON_R} color={withAlpha(palette.cream, 0.1)} />
                <Path path={moonPath} color={palette.cream} />
              </>
            )}

            <Path path={shapes.far} color={theme.mountainFar} />
            <Path path={shapes.mid} color={theme.mountainMid} />
            <Path path={shapes.near} color={theme.mountainNear} />
          </Canvas>
        </View>
      )}
      {children}
    </View>
  );
}
