import { palette } from "@/shared/theme";
import { Circle, DashPathEffect, Line, vec, type SkPoint } from "@shopify/react-native-skia";
import { Text } from "react-native";

export const RETICLE = "#e0181e";
export const DEG = Math.PI / 180;

export type ReticleProps = {
  size: number;
  /** Reticle number the user sees at the top of their polar scope. */
  numberAtTop: number;
  /** Clockwise angle in degrees from the top of the view to Polaris. */
  polarisAngle: number;
  /** Today as a decimal year. Some reticles mark where Polaris sits in different years. */
  year: number;
  /** Distance of Polaris from the pole in arcminutes. */
  polarisDistance: number;
};

export const pointAt = (centre: number, radius: number, angleDeg: number) =>
  vec(
    centre + radius * Math.sin(angleDeg * DEG),
    centre - radius * Math.cos(angleDeg * DEG),
  );

/** Straight reticle line along one direction, from one distance to another. */
export function RadialLine({ centre, from, to, angle, width = 1.2 }: {
  centre: number;
  from: number;
  to: number;
  angle: number;
  width?: number;
}) {
  return (
    <Line
      p1={pointAt(centre, from, angle)}
      p2={pointAt(centre, to, angle)}
      color={RETICLE}
      strokeWidth={width}
    />
  );
}

/** Dotted line from the pole to Polaris, and Polaris itself. Draw inside the Canvas. */
export function PolarisMarker({ centre, polaris }: { centre: number; polaris: SkPoint }) {
  return (
    <>
      <Line
        p1={vec(centre, centre)}
        p2={polaris}
        color={RETICLE}
        strokeWidth={2}
        strokeCap="round"
      >
        <DashPathEffect intervals={[0.1, 6]} />
      </Line>
      <Circle cx={polaris.x} cy={polaris.y} r={5} color={palette.cream} />
    </>
  );
}

/** Reticle number, drawn over the Canvas. */
export function ReticleLabel({ at, children, fontSize = 20 }: {
  at: SkPoint;
  children: number;
  fontSize?: number;
}) {
  return (
    <Text
      style={{
        position: "absolute",
        left: at.x - 14,
        top: at.y - fontSize * 0.6,
        width: 28,
        textAlign: "center",
        color: RETICLE,
        fontSize,
      }}
    >
      {children}
    </Text>
  );
}
