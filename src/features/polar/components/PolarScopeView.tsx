import { palette } from "@/shared/theme";
import {
  Canvas,
  Circle,
  DashPathEffect,
  Line,
  vec,
} from "@shopify/react-native-skia";
import { Text, View } from "react-native";

const RETICLE = "#e0181e";
const LABELLED_HOURS = [0, 3, 6, 9];
const HOURS = Array.from({ length: 12 }, (_, n) => n);
const TEN_MINUTE_MARKS = Array.from({ length: 72 }, (_, i) => i / 6).filter(
  (hours) => !Number.isInteger(hours),
);
const DEG = Math.PI / 180;

const RING_GAP = 8;
const SHORT_TICK = 9;
const LONG_TICK = 30;
const BAR_HALF = 8;

type Props = {
  size: number;
  /** Reticle number the user sees at the top of their polar scope. */
  numberAtTop: number;
  /** Clockwise angle in degrees from the top of the view to Polaris. */
  polarisAngle: number;
};

const pointAt = (centre: number, radius: number, angleDeg: number) =>
  vec(
    centre + radius * Math.sin(angleDeg * DEG),
    centre - radius * Math.cos(angleDeg * DEG),
  );

export function PolarScopeView({ size, numberAtTop, polarisAngle }: Props) {
  const centre = size / 2;
  const outer = size * 0.32;
  const middle = outer - RING_GAP;
  const inner = outer - 2 * RING_GAP;
  const crossEnd = outer + LONG_TICK + 2;
  const angleOf = (hours: number) => (hours - numberAtTop) * 30;
  const polaris = pointAt(centre, middle, polarisAngle);

  const radial = (key: string, from: number, to: number, angle: number) => (
    <Line
      key={key}
      p1={pointAt(centre, from, angle)}
      p2={pointAt(centre, to, angle)}
      color={RETICLE}
      strokeWidth={1.2}
    />
  );

  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        <Circle cx={centre} cy={centre} r={outer} color={RETICLE} style="stroke" strokeWidth={1.5} />
        <Circle cx={centre} cy={centre} r={middle} color={RETICLE} style="stroke" strokeWidth={1.5} />
        <Circle cx={centre} cy={centre} r={inner} color={RETICLE} style="stroke" strokeWidth={1.5} />

        {TEN_MINUTE_MARKS.flatMap((hours) => [
          radial(`out-${hours}`, outer, outer + SHORT_TICK, angleOf(hours)),
          radial(`in-${hours}`, inner - SHORT_TICK, inner, angleOf(hours)),
        ])}

        {HOURS.filter((h) => !LABELLED_HOURS.includes(h)).flatMap((hours) => [
          radial(`hout-${hours}`, outer, outer + LONG_TICK, angleOf(hours)),
          radial(`hin-${hours}`, inner - LONG_TICK, inner, angleOf(hours)),
        ])}

        {LABELLED_HOURS.map((hours) => radial(`cross-${hours}`, 0, crossEnd, angleOf(hours)))}

        {LABELLED_HOURS.flatMap((hours) =>
          [outer - RING_GAP / 2, middle - RING_GAP / 2, inner - RING_GAP / 2].map((radius) => {
            const angle = angleOf(hours) * DEG;
            const mid = pointAt(centre, radius, angleOf(hours));
            const dx = BAR_HALF * Math.cos(angle);
            const dy = BAR_HALF * Math.sin(angle);
            return (
              <Line
                key={`bar-${hours}-${radius}`}
                p1={vec(mid.x - dx, mid.y - dy)}
                p2={vec(mid.x + dx, mid.y + dy)}
                color={RETICLE}
                strokeWidth={1.2}
              />
            );
          }),
        )}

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
      </Canvas>

      {LABELLED_HOURS.map((hours) => {
        const p = pointAt(centre, crossEnd + 13, angleOf(hours));
        return (
          <Text
            key={hours}
            style={{
              position: "absolute",
              left: p.x - 14,
              top: p.y - 12,
              width: 28,
              textAlign: "center",
              color: RETICLE,
              fontSize: 20,
            }}
          >
            {hours}
          </Text>
        );
      })}
    </View>
  );
}
