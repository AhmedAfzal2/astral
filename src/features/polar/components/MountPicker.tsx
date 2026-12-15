import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";
import { Canvas, Circle } from "@shopify/react-native-skia";
import { Pressable, View } from "react-native";
import { MOUNTS, type Mount, type ReticleStyle } from "../mounts";
import { RadialLine, RETICLE } from "./reticles/common";

const THUMBNAIL_SIZE = 76;
const HOURS = Array.from({ length: 12 }, (_, n) => n);
const CROSS_HOURS = [0, 3, 6, 9];

type Sketch = {
  rings: number[];
  crossEnd: number;
  hourTicks: { from: number; to: number }[];
};

// The shape of each reticle with the fine detail left out. 1 is the edge of the thumbnail.
const SKETCHES: Record<ReticleStyle, Sketch> = {
  "sky-watcher": {
    rings: [0.54, 0.63, 0.72],
    crossEnd: 1,
    hourTicks: [{ from: 0.72, to: 0.92 }],
  },
  ioptron: {
    rings: [0.08, 0.48, 0.62, 0.84, 0.98],
    crossEnd: 0.62,
    hourTicks: [
      { from: 0.48, to: 0.62 },
      { from: 0.84, to: 0.98 },
    ],
  },
  clock: {
    rings: [0.8],
    crossEnd: 0.8,
    hourTicks: [{ from: 0.68, to: 0.92 }],
  },
};

function ReticleSketch({ reticle }: { reticle: ReticleStyle }) {
  const { rings, crossEnd, hourTicks } = SKETCHES[reticle];
  const centre = THUMBNAIL_SIZE / 2;
  const scale = centre - 1;

  return (
    <Canvas style={{ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE }}>
      {rings.map((ring) => (
        <Circle key={ring} cx={centre} cy={centre} r={ring * scale} color={RETICLE} style="stroke" strokeWidth={1} />
      ))}
      {CROSS_HOURS.map((hours) => (
        <RadialLine key={hours} centre={centre} from={0} to={crossEnd * scale} angle={hours * 30} width={1} />
      ))}
      {hourTicks.flatMap(({ from, to }) =>
        HOURS.map((hours) => (
          <RadialLine
            key={`${from}-${hours}`}
            centre={centre}
            from={from * scale}
            to={to * scale}
            angle={hours * 30}
            width={1}
          />
        )),
      )}
    </Canvas>
  );
}

/** Pick a mount by what its polar scope looks like. */
export function MountPicker({ selected, onSelect }: { selected: Mount; onSelect: (mount: Mount) => void }) {
  return (
    <View className="flex-row" accessibilityRole="radiogroup">
      {MOUNTS.map((mount) => {
        const isSelected = mount.id === selected.id;
        return (
          <Pressable
            key={mount.id}
            onPress={() => onSelect(mount)}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            accessibilityLabel={mount.name}
            className="flex-1 items-center gap-2 py-2 active:opacity-70"
          >
            <View style={{ opacity: isSelected ? 1 : 0.4 }}>
              <ReticleSketch reticle={mount.reticle} />
            </View>
            <AppText
              className={isSelected ? "font-semibold" : ""}
              style={{ color: isSelected ? palette.cream : withAlpha(palette.white, 0.6) }}
            >
              {mount.name}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
