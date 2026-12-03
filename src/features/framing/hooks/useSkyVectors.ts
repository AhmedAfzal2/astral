import { useMemo } from "react";
import { SkyVector, StarRecord } from "../types";
import { DEG2RAD, getLocalSiderealTimeRad } from "../utils";

// computes 3d ENU vectors for stars given latlon and RA dec
export default function useSkyVectors(
  rawStars: StarRecord[],
  lat: number,
  lon: number,
): SkyVector[] {
  const skyVectors = useMemo(() => {
    const stars = rawStars as StarRecord[];
    const lst = getLocalSiderealTimeRad(new Date(), lon);

    const sample = stars[0];
    const isDegrees = sample ? Math.abs(sample.d) > 2 || sample.r > 6.3 : false;

    return stars
      .filter((s) => s.m <= 6.5)
      .map((s) => {
        const raRad = isDegrees ? s.r * DEG2RAD : s.r;
        const decRad = isDegrees ? s.d * DEG2RAD : s.d;

        const ha = lst - raRad;
        const sinAlt =
          Math.sin(decRad) * Math.sin(lat) +
          Math.cos(decRad) * Math.cos(lat) * Math.cos(ha);
        const alt = Math.asin(Math.max(-1, Math.min(1, sinAlt)));

        const y = -Math.sin(ha) * Math.cos(decRad);
        const x =
          Math.cos(lat) * Math.sin(decRad) -
          Math.sin(lat) * Math.cos(decRad) * Math.cos(ha);
        const az = Math.atan2(y, x);

        const cosAlt = Math.cos(alt);
        return {
          id: s.i,
          name: s.n,
          mag: s.m,
          tint: s.c,
          vx: cosAlt * Math.sin(az), // East
          vy: cosAlt * Math.cos(az), // North
          vz: Math.sin(alt), // Up
        };
      });
  }, [lat, lon]);
  return skyVectors;
}
