import { Check, Moon, MoonStar, Sun, Sunrise, Sunset, type LucideIcon } from "lucide-react-native";
import { View } from "react-native";

import { palette } from "@/shared/theme";
import { AppText, Card } from "@/shared/ui";

import type { Forecast } from "../../api/types";
import { clock } from "../format";
import { type TimelineItem, timeline } from "../forecastView";

const ICONS: Record<TimelineItem["icon"], LucideIcon> = {
  sun: Sunset,
  dark: MoonStar,
  best: Check,
  moon: Moon,
  moonset: Moon,
  dawn: Sun,
  sunrise: Sunrise,
};

/** The night's events in order: sunset, darkness, best window, Moon, dawn. */
export function NightTimeline({ forecast }: { forecast: Forecast }) {
  const items = timeline(forecast);
  if (!items.length) return null;
  return (
    <Card>
      <AppText variant="title" className="mb-1">
        Night timeline
      </AppText>
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const best = item.icon === "best";
        return (
          <View key={`${item.label}-${item.time}`} className="flex-row items-center gap-3 py-1.5">
            <AppText variant="caption" tone="faint" className="w-12">
              {clock(item.time)}
            </AppText>
            <View className={`h-7 w-7 items-center justify-center rounded-full ${best ? "bg-cream" : "bg-char"}`}>
              <Icon size={14} color={best ? palette.ink : palette.cream} />
            </View>
            <AppText variant="body">{item.label}</AppText>
          </View>
        );
      })}
    </Card>
  );
}
