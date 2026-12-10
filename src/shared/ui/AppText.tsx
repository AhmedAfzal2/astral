import { Text, type TextProps } from "react-native";

/** Size and weight. Colour is set separately with `tone`, so the two never fight. */
const VARIANTS = {
  display: "text-6xl font-bold leading-[64px]",
  title: "text-base font-semibold",
  body: "text-[15px] leading-5",
  caption: "text-xs leading-4",
  overline: "text-xs font-bold tracking-[2px] uppercase",
} as const;

/** Text colour. All are cream at different strengths (readable on every dark background). */
const TONES = {
  primary: "text-cream",
  muted: "text-cream/70",
  faint: "text-cream/50",
  inverse: "text-ink",
} as const;

export type TextVariant = keyof typeof VARIANTS;
export type TextTone = keyof typeof TONES;

type Props = TextProps & {
  variant?: TextVariant;
  tone?: TextTone;
};

/**
 * The app's text. Use this instead of <Text> so sizes and colours stay consistent.
 * For a one-off colour (e.g. the rating colour), pass `style={{ color }}`.
 */
export function AppText({ variant = "body", tone = "primary", className, ...rest }: Props) {
  return (
    <Text
      className={`${VARIANTS[variant]} ${TONES[tone]} ${className ?? ""}`}
      maxFontSizeMultiplier={1.4}
      {...rest}
    />
  );
}
