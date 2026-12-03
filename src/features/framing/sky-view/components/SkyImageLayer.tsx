import { Image, type ImageSource } from "expo-image";
import { StyleSheet, View } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { skyToImagePoint, wrap } from "../math/projection";

type Props = {
  /** Where the camera points (J2000). Updated ~60 Hz from the sensors module. */
  ra: SharedValue<number>;
  dec: SharedValue<number>;
  /** Screen-top direction on the sky, degrees from north toward east. */
  positionAngle: Readonly<SharedValue<number>>;
  source: ImageSource | number;
  screenWidth: number;
  screenHeight: number;
  /** Layout size of one tile (dp). */
  tileWidth: number;
  /** Degrees of sky across the screen width (zoom). */
  fieldOfView: SharedValue<number>;
};

const TILE_COUNT = 3; // left copy, main, right copy → seamless when RA wraps 24h → 0h

/**
 * Draws the whole-sky image so the camera's RA/Dec sits at the screen center,
 * rotated by the position angle. Runs entirely on the UI thread (no React re-renders).
 *
 * Structure:
 *   rotator (screen-sized, rotates + scales about the screen center)
 *     strip (3 tiles side by side, translated so the target point is at the center)
 */
export function SkyImageLayer({
  ra,
  dec,
  positionAngle,
  source,
  screenWidth,
  screenHeight,
  tileWidth,
  fieldOfView,
}: Props) {
  const tileHeight = tileWidth / 2;

  const rotatorStyle = useAnimatedStyle(() => {
    // GPU scale from tile size to on-screen sky size (the whole sky = 360° wide).
    const scale = (screenWidth * 360) / fieldOfView.get() / tileWidth;
    return {
      // Image has north up and east left; rotating clockwise by PA puts the
      // sky direction at PA under the top edge of the screen.
      transform: [{ rotate: `${positionAngle.get()}deg` }, { scale }],
    };
  });

  const stripStyle = useAnimatedStyle(() => {
    const point = skyToImagePoint(ra.get(), dec.get(), tileWidth, tileHeight);
    const xInStrip = tileWidth + wrap(point.x, tileWidth); // always inside the middle tile
    return {
      transform: [
        { translateX: screenWidth / 2 - xInStrip },
        { translateY: screenHeight / 2 - point.y },
      ],
    };
  });

  return (
    <View style={styles.clip} pointerEvents="none">
      <Animated.View style={[{ width: screenWidth, height: screenHeight }, rotatorStyle]}>
        <Animated.View
          style={[styles.strip, { width: tileWidth * TILE_COUNT, height: tileHeight }, stripStyle]}
        >
          {Array.from({ length: TILE_COUNT }, (_, i) => (
            <Image
              key={i}
              source={source}
              contentFit="fill"
              style={{ width: tileWidth, height: tileHeight }}
            />
          ))}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    backgroundColor: "black",
  },
  strip: { position: "absolute", left: 0, top: 0, flexDirection: "row" },
});
