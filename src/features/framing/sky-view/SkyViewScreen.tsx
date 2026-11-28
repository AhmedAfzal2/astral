import { useCallback } from "react";
import { useWindowDimensions, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { type EquatorialPointing, useEquatorialPointing } from "@/features/framing/sensors";
import { Crosshair, Readout } from "./components/Crosshair";
import { SkyImageLayer } from "./components/SkyImageLayer";
import { SKY_VIEW_CONFIG } from "./config";

/**
 * Stellarium-style window onto the sky: point the phone and the sky image follows.
 * Uses the sensors module only through its public API.
 */
export function SkyViewScreen() {
  const { width, height } = useWindowDimensions();
  const ra = useSharedValue(0);
  const dec = useSharedValue(0);
  const positionAngle = useSharedValue(0);

  // ~60 Hz: write straight into shared values (UI thread animates, React does not re-render).
  const onPointing = useCallback(
    (p: EquatorialPointing) => {
      ra.set(p.ra);
      dec.set(p.dec);
      positionAngle.set(p.positionAngle);
    },
    [ra, dec, positionAngle],
  );

  const { status, pointing } = useEquatorialPointing({ onPointing });

  const skyWidth = (width * 360) / SKY_VIEW_CONFIG.fieldOfViewDegrees;
  const scale = skyWidth / SKY_VIEW_CONFIG.tileWidth;

  return (
    <View className="flex-1 bg-black">
      <SkyImageLayer
        ra={ra}
        dec={dec}
        positionAngle={positionAngle}
        source={SKY_VIEW_CONFIG.image}
        screenWidth={width}
        screenHeight={height}
        tileWidth={SKY_VIEW_CONFIG.tileWidth}
        scale={scale}
      />
      <Crosshair />
      <Readout
        lines={
          pointing
            ? [
                `RA ${formatHours(pointing.ra)}   Dec ${formatDegrees(pointing.dec)}`,
                `PA ${pointing.positionAngle.toFixed(1)}°`,
              ]
            : [`Waiting for sensors… (${status})`]
        }
      />
    </View>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

function formatHours(hours: number): string {
  const totalMinutes = Math.round(hours * 60);
  return `${pad(Math.floor(totalMinutes / 60) % 24)}h ${pad(totalMinutes % 60)}m`;
}

function formatDegrees(deg: number): string {
  const totalMinutes = Math.round(Math.abs(deg) * 60);
  return `${deg < 0 ? "-" : "+"}${pad(Math.floor(totalMinutes / 60))}° ${pad(totalMinutes % 60)}′`;
}
