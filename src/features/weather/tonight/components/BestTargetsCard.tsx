import { ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";

import { palette } from "@/shared/theme";
import { AppText, Card } from "@/shared/ui";

import type { TargetScore } from "../../targets/score/score";
import { TargetRow } from "../../targets/ui/TargetRow";

type Props = {
  /** Already sorted best-first and without near-duplicates. */
  scores: TargetScore[];
  selectedId: string | null;
  nightName: string;
  hasForecast: boolean;
  onPick: (score: TargetScore) => void;
  onSeeAll?: () => void;
};

/** Top few targets for the shown night. Tap one to make it your target. */
export function BestTargetsCard({ scores, selectedId, nightName, hasForecast, onPick, onSeeAll }: Props) {
  const shown = scores.filter((s) => s.night.usableHours > 0);
  return (
    <Card className="px-2">
      <View className="px-2">
        <AppText variant="title">Best targets {nightName}</AppText>
        <AppText variant="caption" tone="faint" numberOfLines={2}>
          {hasForecast ? "High in a dark sky, away from the Moon, likely clear." : "High in a dark sky, away from the Moon."}{" "}
          Tap one to make it your target.
        </AppText>
      </View>
      <View className="mt-2">
        {shown.length === 0 ? (
          <AppText variant="caption" tone="muted" className="px-2 py-3">
            Nothing is high enough in a dark sky for the rest of this night.
          </AppText>
        ) : (
          shown.map((s) => <TargetRow key={s.target.id} score={s} selected={s.target.id === selectedId} onPress={onPick} />)
        )}
      </View>
      {onSeeAll && (
        <Pressable
          onPress={onSeeAll}
          accessibilityRole="button"
          className="mx-2 mt-1 min-h-12 flex-row items-center justify-between active:opacity-60"
        >
          <AppText variant="body" tone="muted" className="font-semibold">
            See all targets
          </AppText>
          <ChevronRight size={22} color={palette.cream} opacity={0.6} />
        </Pressable>
      )}
    </Card>
  );
}
