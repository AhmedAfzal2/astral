import { Crosshair } from "lucide-react-native";
import { Pressable, View } from "react-native";

import type { SelectedTarget } from "@/shared/selected-target";
import { palette, withAlpha } from "@/shared/theme";
import { AppText, Card } from "@/shared/ui";

import type { TargetScore } from "../../targets/score/score";
import { RATING_STYLE, reasonLines, targetSubtitle, whenLine } from "../../targets/ui/targetView";

type Props = {
  /** The app-wide chosen target, or null. */
  target: SelectedTarget | null;
  /** Its score for the night shown, or null (none chosen, or unknown id). */
  score: TargetScore | null;
  /** "tonight", "Sun 14" ... */
  nightName: string;
  onChoose?: () => void;
};

/** "Your target": what you want to shoot, how good the shown night is for it, and why. */
export function YourTargetCard({ target, score, nightName, onChoose }: Props) {
  if (!target || !score) {
    return (
      <Card>
        <AppText variant="caption" tone="faint">
          Your target
        </AppText>
        <AppText variant="heading" className="mt-1">
          What do you want to shoot?
        </AppText>
        <AppText variant="caption" tone="muted" className="mt-1">
          Pick a target and see when it&apos;s best, here and across the app.
        </AppText>
        <ChooseButton label="Choose a target" onPress={onChoose} primary />
      </Card>
    );
  }

  const rating = RATING_STYLE[score.rating];
  return (
    <Card>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1">
          <AppText variant="caption" tone="faint">
            Your target
          </AppText>
          <AppText variant="heading" className="mt-1" numberOfLines={1}>
            {target.name}
          </AppText>
          <AppText variant="caption" tone="muted" numberOfLines={1}>
            {targetSubtitle(score.target)}
          </AppText>
        </View>
        <View className="items-end">
          <View className="flex-row items-center gap-1.5">
            <View className="h-3 w-3 rounded-full" style={{ backgroundColor: rating.color }} />
            <AppText variant="overline" style={{ color: rating.color }}>
              {rating.word}
            </AppText>
          </View>
          <AppText variant="small" tone="faint" className="mt-0.5">
            {nightName}
          </AppText>
        </View>
      </View>

      <View className="mt-3 gap-1.5 rounded-2xl p-3" style={{ backgroundColor: withAlpha(palette.cream, 0.05) }}>
        <AppText variant="body" className="font-semibold">
          {whenLine(score)}
        </AppText>
        {reasonLines(score).map((line) => (
          <AppText key={line} variant="caption" tone="muted">
            {line}
          </AppText>
        ))}
      </View>

      <ChooseButton label="Change target" onPress={onChoose} />
    </Card>
  );
}

function ChooseButton({ label, onPress, primary = false }: { label: string; onPress?: () => void; primary?: boolean }) {
  if (!onPress) return null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className={`mt-3 min-h-12 flex-row items-center justify-center gap-2 rounded-2xl px-4 active:opacity-70 ${primary ? "bg-cream" : ""}`}
      style={primary ? undefined : { backgroundColor: withAlpha(palette.cream, 0.08) }}
    >
      <Crosshair size={18} color={primary ? palette.ink : palette.cream} />
      <AppText variant="body" tone={primary ? "inverse" : "primary"} className="font-semibold">
        {label}
      </AppText>
    </Pressable>
  );
}
