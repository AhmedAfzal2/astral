import { useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { palette } from "@/shared/theme";

const TOOLBAR_HEIGHT = 56;

/**
 * Header for a page that starts with a cover photo (see Cover): see-through over the photo, then
 * solid with the title once the photo has scrolled away. With no photo (`coverHeight` 0) it is
 * always solid, and the page has to leave `headerHeight` free at the top.
 */
export function useCoverHeader(title: string, coverHeight: number) {
  const headerHeight = useSafeAreaInsets().top + TOOLBAR_HEIGHT;
  const [scrolledPast, setScrolledPast] = useState(false);
  const overPhoto = coverHeight > 0 && !scrolledPast;

  return {
    headerHeight,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
      setScrolledPast(event.nativeEvent.contentOffset.y >= coverHeight - headerHeight),
    headerOptions: {
      title: overPhoto ? "" : title,
      headerTransparent: true,
      headerStyle: { backgroundColor: overPhoto ? "transparent" : palette.char },
    },
  };
}
