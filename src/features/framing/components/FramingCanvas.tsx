import {
  Canvas,
  Line,
  Path,
  Text as SkiaText,
  matchFont,
  type SkPath,
} from "@shopify/react-native-skia";
import { memo, useMemo } from "react";
import {
  type SharedValue,
  useDerivedValue,
} from "react-native-reanimated";

import type { LabelStar } from "@/features/framing/hooks/useStarPaths";
import { TINT_COLORS } from "@/features/framing/hooks/useStarPaths";

interface FramingCanvasProps {
  width: number;
  height: number;
  starPaths: SharedValue<SkPath[]>;
  constellationPath: SharedValue<SkPath>;
  labelStars: LabelStar[];
}

interface StarPathCanvasProps {
  width: number;
  height: number;
  starPaths: SharedValue<SkPath[]>;
  constellationPath: SharedValue<SkPath>;
}

function TintedStarPath({
  starPaths,
  tint,
}: {
  starPaths: SharedValue<SkPath[]>;
  tint: number;
}) {
  const path = useDerivedValue(() => starPaths.get()[tint]);
  return <Path path={path} color={TINT_COLORS[tint]} />;
}

function StarPathCanvas({
  width,
  height,
  starPaths,
  constellationPath,
}: StarPathCanvasProps) {
  const constellation = useDerivedValue(() => constellationPath.get());

  return (
    <Canvas
      pointerEvents="none"
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: "100%",
        height: "100%",
      }}
    >
      <Path
        path={constellation}
        style="stroke"
        strokeWidth={1}
        color="#0fa8"
      />
      {TINT_COLORS.map((_, tint) => (
        <TintedStarPath key={tint} starPaths={starPaths} tint={tint} />
      ))}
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
    </Canvas>
  );
}

const MemoizedStarPathCanvas = memo(StarPathCanvas);

function FramingCanvas({
  width,
  height,
  starPaths,
  constellationPath,
  labelStars,
}: FramingCanvasProps) {
  const labelFont = useMemo(
    () => matchFont({ fontFamily: "sans-serif", fontSize: 11 }),
    [],
  );

  return (
    <>
      <MemoizedStarPathCanvas
        width={width}
        height={height}
        starPaths={starPaths}
        constellationPath={constellationPath}
      />
      <Canvas
        pointerEvents="none"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "100%",
        }}
      >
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
      </Canvas>
    </>
  );
}

export default memo(FramingCanvas);
