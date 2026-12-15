import { Canvas, Circle } from "@shopify/react-native-skia";
import { View } from "react-native";
import {
  PolarisMarker,
  RadialLine,
  RETICLE,
  ReticleLabel,
  pointAt,
  type ReticleProps,
} from "./common";

const HOURS = Array.from({ length: 12 }, (_, n) => n);
const CROSS_HOURS = [0, 3, 6, 9];

const HOUR_TICK = 10;
const HALF_TICK = 5;

/** Plain 12-hour clock reticle with every number shown, like Stellarium's. */
export function ClockReticle({ size, numberAtTop, polarisAngle }: ReticleProps) {
  const centre = size / 2;
  const ring = size * 0.32;
  const angleOf = (hours: number) => (hours - numberAtTop) * 30;

  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        <Circle cx={centre} cy={centre} r={ring} color={RETICLE} style="stroke" strokeWidth={1.5} />

        {CROSS_HOURS.map((hours) => (
          <RadialLine key={`cross-${hours}`} centre={centre} from={0} to={ring} angle={angleOf(hours)} width={1} />
        ))}
        {HOURS.map((hours) => (
          <RadialLine
            key={`hour-${hours}`}
            centre={centre}
            from={ring - HOUR_TICK}
            to={ring + HOUR_TICK}
            angle={angleOf(hours)}
            width={2}
          />
        ))}
        {HOURS.map((hours) => (
          <RadialLine
            key={`half-${hours}`}
            centre={centre}
            from={ring - HALF_TICK}
            to={ring + HALF_TICK}
            angle={angleOf(hours + 0.5)}
          />
        ))}

        <PolarisMarker centre={centre} polaris={pointAt(centre, ring, polarisAngle)} />
      </Canvas>

      {HOURS.map((hours) => (
        <ReticleLabel key={hours} at={pointAt(centre, ring + 30, angleOf(hours))} fontSize={17}>
          {hours}
        </ReticleLabel>
      ))}
    </View>
  );
}
