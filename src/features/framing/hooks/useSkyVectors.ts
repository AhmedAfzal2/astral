import { useMemo } from "react";
import { SkyVectors } from "../types";
import { getLocalSiderealTimeRad } from "../utils";

// Computes 3D ENU unit vectors for stars given observer lat/lon (radians) and RA/Dec (radians)
export default function useSkyVectors(
  ras: Float32Array,
  decs: Float32Array,
  lat: number,
  lon: number,
): SkyVectors {
  return useMemo(() => {
    const count = ras.length;
    const xs = new Float32Array(count);
    const ys = new Float32Array(count);
    const zs = new Float32Array(count);

    const lst = getLocalSiderealTimeRad(new Date(), lon);
    const sinLat = Math.sin(lat);
    const cosLat = Math.cos(lat);

    for (let i = 0; i < count; i++) {
      const ra = ras[i];
      const dec = decs[i];

      const ha = lst - ra;
      const sinHa = Math.sin(ha);
      const cosHa = Math.cos(ha);
      const sinDec = Math.sin(dec);
      const cosDec = Math.cos(dec);

      // Direct ENU unit components (avoids Math.asin and Math.atan2)
      xs[i] = -cosDec * sinHa; // East
      ys[i] = cosLat * sinDec - sinLat * cosDec * cosHa; // North
      zs[i] = sinLat * sinDec + cosLat * cosDec * cosHa; // Up
    }

    return { xs, ys, zs };
  }, [ras, decs, lat, lon]);
}
