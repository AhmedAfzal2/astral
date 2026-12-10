import { View } from "react-native";

import { AppText } from "@/shared/ui";

import type { Hour } from "../../api/types";
import { clock, pct } from "../format";

const num = (x: number | null, unit: string, digits = 0) => (x == null ? "–" : `${x.toFixed(digits)}${unit}`);

/** The raw numbers behind one hour, for users who want to judge for themselves. */
export function HourDetail({ hour }: { hour: Hour }) {
  const i = hour.inputs;
  const models = Object.entries(i.cloud_cover_by_model)
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k} ${Math.round(v!)}%`)
    .join(" · ");
  const rows: [string, string][] = [
    ["Sky", `clear ${pct(hour.sky.clear)} · thin high ${pct(hour.sky.thin_high)} · blocked ${pct(hour.sky.blocked)}`],
    ["Cloud by height", `low ${num(i.cloud_cover_low, "%")} · mid ${num(i.cloud_cover_mid, "%")} · high ${num(i.cloud_cover_high, "%")}`],
    ["Each weather model", models || "–"],
    ["Models disagree by", num(i.models_disagree_pct, "%")],
    ["Sky quality if clear", hour.quality == null ? "not rated (not dark)" : `${Math.round(hour.quality)}/100`],
    ["Humidity · dew point", `${num(i.relative_humidity, "%")} · ${num(i.dew_point_c, "°C", 1)} (air ${num(i.temperature_c, "°C", 1)})`],
    ["Wind", num(i.wind_kmh, " km/h")],
    ["Seeing", num(i.seeing_arcsec, "″", 1)],
    ["Haze (aerosol) · dust", `${num(i.aerosol_optical_depth, "", 2)} · ${num(i.dust_ugm3, " µg/m³")}`],
    ["Moon", `${Math.round(hour.moon_alt_deg)}° up, ${pct(hour.moon_illumination)} lit`],
  ];
  return (
    <View className="mt-3 rounded-2xl bg-char p-3">
      <AppText variant="title" className="mb-1 text-sm">
        {clock(hour.time)}
      </AppText>
      {rows.map(([k, v]) => (
        <View key={k} className="flex-row justify-between gap-3 py-0.5">
          <AppText variant="caption" tone="faint">
            {k}
          </AppText>
          <AppText variant="caption" tone="muted" className="flex-shrink text-right">
            {v}
          </AppText>
        </View>
      ))}
    </View>
  );
}
