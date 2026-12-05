import { useEffect, useState } from "react";
import type { SharedValue } from "react-native-reanimated";

export type LearnedValues = { noiseFloor: number; renderDelay: number };

/** Diagnostics only: copies the smoothing's learned settings into React state twice a second. */
export function useLearnedValues(
  learned: { noiseFloor: SharedValue<number>; renderDelay: SharedValue<number> },
  active: boolean,
) {
  const [values, setValues] = useState<LearnedValues | null>(null);

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => {
      setValues({ noiseFloor: learned.noiseFloor.get(), renderDelay: learned.renderDelay.get() });
    }, 500);
    return () => clearInterval(id);
  }, [active, learned]);

  return values;
}
