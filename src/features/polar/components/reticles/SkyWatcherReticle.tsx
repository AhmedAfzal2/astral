import { Canvas, Circle, Line, vec } from "@shopify/react-native-skia";
import { View } from "react-native";
import { starAdventurerMark } from "../../reticle";
import {
  DEG,
  PolarisMarker,
  RadialLine,
  RETICLE,
  ReticleLabel,
  pointAt,
  type ReticleProps,
} from "./common";

const LABELLED_HOURS = [0, 3, 6, 9];
const UNLABELLED_HOURS = Array.from({ length: 12 }, (_, n) => n).filter(
  (hours) => !LABELLED_HOURS.includes(hours),
);
const TEN_MINUTE_MARKS = Array.from({ length: 72 }, (_, i) => i / 6).filter(
  (hours) => !Number.isInteger(hours),
);

const RING_GAP = 8;
const SHORT_TICK = 9;
const LONG_TICK = 30;
const BAR_HALF = 8;

/** Sky-Watcher Star Adventurer reticle. Polaris sits where its distance from the pole falls between the marks. */
export function SkyWatcherReticle({ size, numberAtTop, polarisAngle, polarisDistance }: ReticleProps) {
  const centre = size / 2;
  const outer = size * 0.32;
  const middle = outer - RING_GAP;
  const inner = outer - 2 * RING_GAP;
  const polarisRadius = outer - (RING_GAP / 2) * starAdventurerMark(polarisDistance);
  const crossEnd = outer + LONG_TICK + 2;
  const angleOf = (hours: number) => (hours - numberAtTop) * 30;

  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        {[outer, middle, inner].map((r) => (
          <Circle key={r} cx={centre} cy={centre} r={r} color={RETICLE} style="stroke" strokeWidth={1.5} />
        ))}

        {TEN_MINUTE_MARKS.map((hours) => (
          <RadialLine key={`out-${hours}`} centre={centre} from={outer} to={outer + SHORT_TICK} angle={angleOf(hours)} />
        ))}
        {TEN_MINUTE_MARKS.map((hours) => (
          <RadialLine key={`in-${hours}`} centre={centre} from={inner - SHORT_TICK} to={inner} angle={angleOf(hours)} />
        ))}
        {UNLABELLED_HOURS.map((hours) => (
          <RadialLine key={`hout-${hours}`} centre={centre} from={outer} to={outer + LONG_TICK} angle={angleOf(hours)} />
        ))}
        {UNLABELLED_HOURS.map((hours) => (
          <RadialLine key={`hin-${hours}`} centre={centre} from={inner - LONG_TICK} to={inner} angle={angleOf(hours)} />
        ))}
        {LABELLED_HOURS.map((hours) => (
          <RadialLine key={`cross-${hours}`} centre={centre} from={0} to={crossEnd} angle={angleOf(hours)} />
        ))}

        {LABELLED_HOURS.flatMap((hours) =>
          [outer, middle, inner].map((ring) => {
            const angle = angleOf(hours) * DEG;
            const mid = pointAt(centre, ring - RING_GAP / 2, angleOf(hours));
            const dx = BAR_HALF * Math.cos(angle);
            const dy = BAR_HALF * Math.sin(angle);
            return (
              <Line
                key={`bar-${hours}-${ring}`}
                p1={vec(mid.x - dx, mid.y - dy)}
                p2={vec(mid.x + dx, mid.y + dy)}
                color={RETICLE}
                strokeWidth={1.2}
              />
            );
          }),
        )}

        <PolarisMarker centre={centre} polaris={pointAt(centre, polarisRadius, polarisAngle)} />
      </Canvas>

      {LABELLED_HOURS.map((hours) => (
        <ReticleLabel key={hours} at={pointAt(centre, crossEnd + 13, angleOf(hours))}>
          {hours}
        </ReticleLabel>
      ))}
    </View>
  );
}
