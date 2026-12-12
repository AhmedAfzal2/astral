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
const TEN_MINUTE_MARKS = Array.from({ length: 72 }, (_, i) => i / 6).filter(
  (hours) => !Number.isInteger(hours),
);

// Everything below is in arcminutes from the pole, as printed on the dial
const CENTRE_CIRCLE = 4;
const BANDS = [
  { inner: 36, middle: 40, outer: 44 }, // Polaris
  { inner: 60, middle: 65, outer: 70 }, // Sigma Octantis, for the southern hemisphere
];
const NUMBERS_AT = 52;
const CROSS_END = 76;
// The crosshair stops on both sides of the numbers
const CROSS_PARTS = [
  { from: 0, to: 47 },
  { from: 57, to: CROSS_END },
];
const SHORT_TICK_HALF = 1.5;

/** iOptron AccuAlign polar scope dial (SkyGuider Pro and others), drawn to scale. */
export function IOptronReticle({ size, numberAtTop, polarisAngle, polarisDistance }: ReticleProps) {
  const centre = size / 2;
  const scale = (size * 0.46) / CROSS_END;
  const angleOf = (hours: number) => (hours - numberAtTop) * 30;

  return (
    <View style={{ width: size, height: size }}>
      <Canvas style={{ width: size, height: size }}>
        {[CENTRE_CIRCLE, ...BANDS.flatMap((band) => [band.inner, band.middle, band.outer])].map((arcmin) => (
          <Circle
            key={arcmin}
            cx={centre}
            cy={centre}
            r={arcmin * scale}
            color={RETICLE}
            style="stroke"
            strokeWidth={1.2}
          />
        ))}

        {CROSS_HOURS.flatMap((hours) =>
          CROSS_PARTS.map(({ from, to }) => (
            <RadialLine
              key={`cross-${hours}-${from}`}
              centre={centre}
              from={from * scale}
              to={to * scale}
              angle={angleOf(hours)}
              width={1}
            />
          )),
        )}
        {BANDS.flatMap((band) => [
          ...HOURS.map((hours) => (
            <RadialLine
              key={`hour-${band.middle}-${hours}`}
              centre={centre}
              from={band.inner * scale}
              to={band.outer * scale}
              angle={angleOf(hours)}
            />
          )),
          ...TEN_MINUTE_MARKS.map((hours) => (
            <RadialLine
              key={`tick-${band.middle}-${hours}`}
              centre={centre}
              from={(band.middle - SHORT_TICK_HALF) * scale}
              to={(band.middle + SHORT_TICK_HALF) * scale}
              angle={angleOf(hours)}
              width={1}
            />
          )),
        ])}

        <PolarisMarker centre={centre} polaris={pointAt(centre, polarisDistance * scale, polarisAngle)} />
      </Canvas>

      {HOURS.map((hours) => (
        <ReticleLabel key={hours} at={pointAt(centre, NUMBERS_AT * scale, angleOf(hours))} fontSize={15}>
          {hours === 0 ? 12 : hours}
        </ReticleLabel>
      ))}
    </View>
  );
}
