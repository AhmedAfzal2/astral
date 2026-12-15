import {
  Moon,
  MoonStar,
  Sun,
  Sunrise,
  Sunset,
  type LucideIcon,
} from "lucide-react-native";

import type { TimelineItem } from "../forecastView";

/** One icon per kind of night event, used on the hour graph and in the hour details. */
export const EVENT_ICONS: Record<TimelineItem["icon"], LucideIcon> = {
  sunset: Sunset,
  dark: MoonStar,
  moonrise: Moon,
  moonset: Moon,
  dawn: Sun,
  sunrise: Sunrise,
};
