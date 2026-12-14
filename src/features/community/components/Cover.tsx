import { Image } from "expo-image";
import type { ReactNode } from "react";
import { View } from "react-native";
import { palette, withAlpha } from "@/shared/theme";
import { postImageUrl } from "../posts";

const TOP_SHADE = `linear-gradient(to bottom, ${withAlpha("#000000", 0.5)}, ${withAlpha("#000000", 0)})`;
const BOTTOM_FADE = `linear-gradient(to bottom, ${withAlpha(palette.char, 0)}, ${palette.char})`;

type Props = {
  /** The post's preview image. */
  path: string;
  height: number;
  /** Fades the bottom into the page, for a title placed over it. */
  fade?: boolean;
  children?: ReactNode;
};

/** A photo across the top of a page, under a see-through header (see useCoverHeader). */
export function Cover({ path, height, fade = false, children }: Props) {
  return (
    <View style={{ height, backgroundColor: palette.ink }}>
      <Image
        source={{ uri: postImageUrl(path) }}
        style={{ flex: 1 }}
        contentFit="cover"
        transition={150}
        accessible={false}
        accessibilityIgnoresInvertColors
      />
      <View className="absolute inset-x-0 top-0 h-[112px]" style={{ backgroundImage: TOP_SHADE }} pointerEvents="none" />
      {fade ? (
        <View className="absolute inset-x-0 bottom-0 h-1/2" style={{ backgroundImage: BOTTOM_FADE }} pointerEvents="none" />
      ) : null}
      {children ? <View className="absolute inset-x-0 bottom-0">{children}</View> : null}
    </View>
  );
}
