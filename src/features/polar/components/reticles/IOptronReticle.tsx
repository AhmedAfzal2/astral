import { Canvas, Circle, Group, Path } from "@shopify/react-native-skia";
import { StyleSheet, View } from "react-native";
import {
  DEG,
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
  { inner: 36, middle: 40, outer: 44, halfHourTick: 2.6, tick: 1.5 }, // Polaris
  { inner: 60, middle: 65, outer: 70, halfHourTick: 3.2, tick: 1.8 }, // Sigma Octantis, for the southern hemisphere
];
const CROSS_END = 44;
const NUMBERS_AT = 52;
const EDGE = 88; // furthest label corner, so nothing is cut off when the dial turns

// Ring names: a line under the text, then an arrow to the ring. x is right and y is down from the pole.
const CALLOUTS = [
  { ring: 4, x: [6.1, 15.4], y: -8.8, arrowFrom: 0, tip: 43 },
  { ring: 36, x: [4.6, 16.3], y: -24.1, arrowFrom: 1, tip: 32 },
  { ring: 40, x: [18.8, 30.5], y: 10, arrowFrom: 1, tip: 108 },
  { ring: 44, x: [10.2, 22], y: 23.2, arrowFrom: 1, tip: 137 },
  { ring: 60, x: [-35.6, -23.9], y: -72.7, arrowFrom: 1, tip: 343 },
  { ring: 65, x: [-61.2, -49.5], y: -55.6, arrowFrom: 1, tip: 318 },
  { ring: 70, x: [-72.7, -61], y: -44.1, arrowFrom: 1, tip: 306 },
] as const;
const CALLOUT_TEXT_ABOVE = 3.4;
const ARROW_LENGTH = 3.2;
const ARROW_HALF_WIDTH = 0.8;

/** The bent line and arrowhead of one ring name, as SVG paths. */
function calloutPaths({ ring, x, y, arrowFrom, tip }: (typeof CALLOUTS)[number], centre: number, scale: number) {
  const at = (px: number, py: number) => `${centre + px * scale} ${centre + py * scale}`;
  const tipX = ring * Math.sin(tip * DEG);
  const tipY = -ring * Math.cos(tip * DEG);
  const elbowX = x[arrowFrom];
  const length = Math.hypot(tipX - elbowX, tipY - y);
  const ux = (tipX - elbowX) / length;
  const uy = (tipY - y) / length;
  const baseX = tipX - ux * ARROW_LENGTH;
  const baseY = tipY - uy * ARROW_LENGTH;
  return {
    line: `M ${at(x[1 - arrowFrom], y)} L ${at(elbowX, y)} L ${at(baseX, baseY)}`,
    arrow: `M ${at(tipX, tipY)} L ${at(baseX - uy * ARROW_HALF_WIDTH, baseY + ux * ARROW_HALF_WIDTH)} L ${at(baseX + uy * ARROW_HALF_WIDTH, baseY - ux * ARROW_HALF_WIDTH)} Z`,
  };
}

/** iOptron AccuAlign polar scope dial (SkyGuider Pro and others), drawn to scale. */
export function IOptronReticle({ size, numberAtTop, polarisAngle, polarisDistance }: ReticleProps) {
  const centre = size / 2;
  const scale = centre / EDGE;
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

        {CROSS_HOURS.map((hours) => (
          <RadialLine key={`cross-${hours}`} centre={centre} from={0} to={CROSS_END * scale} angle={angleOf(hours)} />
        ))}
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
          ...TEN_MINUTE_MARKS.map((hours) => {
            const half = Number.isInteger(hours * 2) ? band.halfHourTick : band.tick;
            return (
              <RadialLine
                key={`tick-${band.middle}-${hours}`}
                centre={centre}
                from={(band.middle - half) * scale}
                to={(band.middle + half) * scale}
                angle={angleOf(hours)}
                width={1}
              />
            );
          }),
        ])}

        <Group origin={{ x: centre, y: centre }} transform={[{ rotate: angleOf(0) * DEG }]}>
          {CALLOUTS.map((callout) => {
            const { line, arrow } = calloutPaths(callout, centre, scale);
            return (
              <Group key={callout.ring} color={RETICLE}>
                <Path path={line} style="stroke" strokeWidth={1} />
                <Path path={arrow} />
              </Group>
            );
          })}
        </Group>

        <PolarisMarker centre={centre} polaris={pointAt(centre, polarisDistance * scale, polarisAngle)} />
      </Canvas>

      {HOURS.map((hours) => (
        <ReticleLabel key={hours} at={pointAt(centre, NUMBERS_AT * scale, angleOf(hours))} fontSize={17}>
          {hours === 0 ? 12 : hours}
        </ReticleLabel>
      ))}
      <View style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${angleOf(0)}deg` }] }]}>
        {CALLOUTS.map(({ ring, x, y }) => (
          <ReticleLabel
            key={ring}
            at={{ x: centre + ((x[0] + x[1]) / 2) * scale, y: centre + (y - CALLOUT_TEXT_ABOVE) * scale }}
            fontSize={11}
          >
            {`${ring}'`}
          </ReticleLabel>
        ))}
      </View>
    </View>
  );
}
