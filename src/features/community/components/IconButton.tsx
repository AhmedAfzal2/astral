import type { LucideIcon } from "lucide-react-native";
import { Pressable } from "react-native";
import { palette } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";

const ALIGN = { start: "items-start", end: "items-end" };

type Props = {
  icon: LucideIcon;
  /** Read out by screen readers. */
  label: string;
  onPress: () => void;
  color?: string;
  /** Puts the icon at this side of its box, to line it up with the page's edge. */
  edge?: "start" | "end";
  disabled?: boolean;
};

/** An icon to tap. The 48 box is its real size because Android ignores hitSlop in the page header. */
export function IconButton({ icon: Icon, label, onPress, color = palette.white, edge, disabled = false }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={ripple.icon}
      className={`h-[48px] w-[48px] justify-center ios:active:opacity-70 ${edge ? ALIGN[edge] : "items-center"}`}
    >
      <Icon color={color} size={24} />
    </Pressable>
  );
}
