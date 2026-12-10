import { useEffect } from "react";
import { usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from "react-native-gesture-handler";
import { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

const MAX_SCALE = 8;
const DOUBLE_TAP_SCALE = 3;
const DOUBLE_TAP_MS = 250;

type Size = { width: number; height: number };

/** How the photo is zoomed: its scale and how far its centre has moved from the area's centre. */
export type ZoomView = { scale: number; x: number; y: number };

export const UNZOOMED: ZoomView = { scale: 1, x: 0, y: 0 };

/**
 * Pinch to zoom around the fingers, drag to move while zoomed, and double tap to zoom in on a
 * spot or back out. The photo never zooms out past fitting the area or moves past its edges.
 * `area` is the space the photo is shown in, `content` the photo's size when it just fits.
 * Everything runs on the UI thread; `onSettle` gets the view once a gesture or animation ends.
 */
export function usePhotoZoom(area: Size, content: Size, onSettle: (view: ZoomView) => void) {
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);

  useEffect(() => {
    scale.set(1);
    x.set(0);
    y.set(0);
    onSettle(UNZOOMED);
  }, [area.width, area.height, content.width, content.height, scale, x, y, onSettle]);

  const limit = (value: number, size: number, areaSize: number, nextScale: number) => {
    "worklet";
    const max = Math.max(0, (size * nextScale - areaSize) / 2);
    return Math.min(max, Math.max(-max, value));
  };

  const settle = () => {
    "worklet";
    scheduleOnRN(onSettle, { scale: scale.get(), x: x.get(), y: y.get() });
  };

  /** Scales by `factor` keeping the point (`focalX`, `focalY`) of the area under the fingers. */
  const zoomAt = (factor: number, focalX: number, focalY: number) => {
    "worklet";
    const current = scale.get();
    const next = Math.min(MAX_SCALE, Math.max(1, current * factor));
    const applied = next / current;
    const fx = focalX - area.width / 2;
    const fy = focalY - area.height / 2;
    scale.set(next);
    x.set(limit(fx - (fx - x.get()) * applied, content.width, area.width, next));
    y.set(limit(fy - (fy - y.get()) * applied, content.height, area.height, next));
  };

  const pinch = usePinchGesture({
    onUpdate: (event) => {
      "worklet";
      zoomAt(event.scaleChange, event.focalX, event.focalY);
    },
    onDeactivate: settle,
  });

  const pan = usePanGesture({
    maxPointers: 2,
    onUpdate: (event) => {
      "worklet";
      const current = scale.get();
      x.set(limit(x.get() + event.changeX, content.width, area.width, current));
      y.set(limit(y.get() + event.changeY, content.height, area.height, current));
    },
    onDeactivate: settle,
  });

  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: (event) => {
      "worklet";
      const zoomingIn = scale.get() < 1.01;
      const next = zoomingIn ? DOUBLE_TAP_SCALE : 1;
      const fx = event.x - area.width / 2;
      const fy = event.y - area.height / 2;
      const nextX = zoomingIn ? limit(fx - (fx - x.get()) * next, content.width, area.width, next) : 0;
      const nextY = zoomingIn ? limit(fy - (fy - y.get()) * next, content.height, area.height, next) : 0;
      const timing = { duration: DOUBLE_TAP_MS };
      x.set(withTiming(nextX, timing));
      y.set(withTiming(nextY, timing));
      scale.set(
        withTiming(next, timing, (finished) => {
          if (finished) scheduleOnRN(onSettle, { scale: next, x: nextX, y: nextY });
        }),
      );
    },
  });

  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);

  const photoStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: scale.get() }],
  }));

  return { gesture, photoStyle, scale, x, y };
}
