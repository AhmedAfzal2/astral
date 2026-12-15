import { Check } from "lucide-react-native";
import { memo } from "react";
import { Pressable, View } from "react-native";

import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { TargetScore } from "../score/score";
import { groupIcon, RATING_STYLE, targetSubtitle, whenLine } from "./targetView";

type Props = {
  score: TargetScore;
  selected?: boolean;
  onPress: (score: TargetScore) => void;
};

/** One target in a list: icon, name, kind, when it's up, and its rating word. */
export const TargetRow = memo(function TargetRow({ score, selected = false, onPress }: Props) {
  const t = score.target;
  const Icon = groupIcon(t);
  const rating = RATING_STYLE[score.rating];
  return (
    <Pressable
      onPress={() => onPress(score)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${t.name}, ${targetSubtitle(t)}. ${rating.word}. ${whenLine(score)}`}
      className="min-h-[72px] flex-row items-center gap-3 rounded-2xl px-3 py-2 active:opacity-60"
      style={{ backgroundColor: selected ? withAlpha(palette.cream, 0.1) : "transparent" }}
    >
      <View
        className="h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: withAlpha(palette.cream, 0.07) }}
      >
        <Icon size={22} color={palette.cream} />
      </View>
      <View className="flex-1">
        <AppText variant="title" numberOfLines={1}>
          {t.name}
        </AppText>
        <AppText variant="small" tone="muted" numberOfLines={1}>
          {targetSubtitle(t)}
        </AppText>
        <AppText variant="small" tone="faint" numberOfLines={1}>
          {whenLine(score)}
        </AppText>
      </View>
      <View className="items-end gap-1">
        {selected ? (
          <Check size={20} color={palette.cream} />
        ) : (
          <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: rating.color }} />
        )}
        <AppText variant="small" className="font-semibold" style={{ color: rating.color }}>
          {rating.word}
        </AppText>
      </View>
    </Pressable>
  );
});
