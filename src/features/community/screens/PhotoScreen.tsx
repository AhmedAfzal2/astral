import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, type LayoutRectangle, PixelRatio, Pressable, Text, View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { ripple } from "@/shared/theme/ripple";
import { UNZOOMED, usePhotoZoom, type ZoomView } from "../hooks/usePhotoZoom";
import { openCommunity } from "../navigation";
import { formatDate, type PhotoObject, type Post, postImageUrl, usePost } from "../posts";

/** How many of the most notable objects get a label, so the photo stays readable. */
const MAX_LABELS = 15;
const MARKER_SIZE = 22;
/**
 * Size of a name tag (text-xs with its padding and margin) at the default font size, measured on
 * a phone with a little to spare, used to keep names from covering each other.
 */
const CHAR_WIDTH = 6;
const TAG_PADDING = 20;
const TAG_HEIGHT = 20;

type Side = "right" | "left";
type Box = { x: number; y: number; width: number; height: number };
type Size = { width: number; height: number };
/** `left` and `top` are where the object is while the photo is not zoomed. */
type Placement = { object: PhotoObject; left: number; top: number; side: Side | null };

function fittedSize(post: Post, area: Size): Size {
  const fit = Math.min(area.width / post.image_width, area.height / post.image_height);
  return { width: post.image_width * fit, height: post.image_height * fit };
}

/**
 * Where an object sits in the area while the photo is not zoomed. The photo is scaled to fit and
 * centred; object positions are in the photo's pixels with the centre of the first pixel at 1, 1.
 */
function unzoomedPosition(post: Post, object: PhotoObject, area: Size) {
  const fit = Math.min(area.width / post.image_width, area.height / post.image_height);
  return {
    left: (area.width - post.image_width * fit) / 2 + (object.x - 0.5) * fit,
    top: (area.height - post.image_height * fit) / 2 + (object.y - 0.5) * fit,
  };
}

/** Where an unzoomed position is shown for a zoom view. */
function zoomed(position: { left: number; top: number }, area: Size, view: ZoomView) {
  return {
    left: area.width / 2 + (position.left - area.width / 2) * view.scale + view.x,
    top: area.height / 2 + (position.top - area.height / 2) * view.scale + view.y,
  };
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Every marker is drawn. Then, for the current zoom view and most notable objects first, each
 * name goes on the side of its marker where it stays in the area and covers no marker or name,
 * preferring the side facing the middle. If neither side is free, only the marker is drawn.
 */
function placeLabels(post: Post, objects: PhotoObject[], area: Size, view: ZoomView): Placement[] {
  const fontScale = PixelRatio.getFontScale();
  const unzoomed = objects.map((object) => unzoomedPosition(post, object, area));
  const positions = unzoomed.map((position) => zoomed(position, area, view));
  const taken: Box[] = positions.map(({ left, top }) => ({
    x: left - MARKER_SIZE / 2,
    y: top - MARKER_SIZE / 2,
    width: MARKER_SIZE,
    height: MARKER_SIZE,
  }));
  return objects.map((object, index) => {
    const { left, top } = positions[index];
    const width = (object.name.length * CHAR_WIDTH + TAG_PADDING) * fontScale;
    const height = TAG_HEIGHT * fontScale;
    const tags: Record<Side, Box> = {
      right: { x: left + MARKER_SIZE / 2, y: top - height / 2, width, height },
      left: { x: left - MARKER_SIZE / 2 - width, y: top - height / 2, width, height },
    };
    const sides: Side[] = left < area.width / 2 ? ["right", "left"] : ["left", "right"];
    const inArea = top - height / 2 >= 0 && top + height / 2 <= area.height;
    const side = inArea
      ? (sides.find((candidate) => {
          const tag = tags[candidate];
          return tag.x >= 0 && tag.x + tag.width <= area.width && !taken.some((box) => overlaps(box, tag));
        }) ?? null)
      : null;
    if (side) taken.push(tags[side]);
    return { object, ...unzoomed[index], side };
  });
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Zoom = { scale: SharedValue<number>; x: SharedValue<number>; y: SharedValue<number> };

/** A marker, and the name where there is room. It follows the photo while it is zoomed or moved. */
function Label({ placement: { object, left, top, side }, area, zoom }: { placement: Placement; area: Size; zoom: Zoom }) {
  const position = useAnimatedStyle(() => {
    const shownLeft = area.width / 2 + (left - area.width / 2) * zoom.scale.get() + zoom.x.get();
    const shownTop = area.height / 2 + (top - area.height / 2) * zoom.scale.get() + zoom.y.get();
    return side === "left"
      ? { top: shownTop - MARKER_SIZE / 2, right: area.width - shownLeft - MARKER_SIZE / 2 }
      : { top: shownTop - MARKER_SIZE / 2, left: shownLeft - MARKER_SIZE / 2 };
  });
  return (
    <AnimatedPressable
      onPress={() => openCommunity.target(object.id)}
      accessibilityRole="link"
      accessibilityLabel={`${object.name}, ${object.type_label}`}
      hitSlop={6}
      className="absolute items-center"
      style={[{ flexDirection: side === "left" ? "row-reverse" : "row" }, position]}
    >
      <View
        className="rounded-full border-2 border-cream"
        style={{ width: MARKER_SIZE, height: MARKER_SIZE }}
      />
      {side ? (
        <Text
          className="mx-1 rounded bg-char/70 px-1.5 py-0.5 text-xs font-medium text-white"
          numberOfLines={1}
        >
          {object.name}
        </Text>
      ) : null}
    </AnimatedPressable>
  );
}

/** The photo, zoomable, with its labels. */
function ZoomablePhoto({
  post,
  area,
  objects,
  showLabels,
}: {
  post: Post;
  area: Size;
  objects: PhotoObject[];
  showLabels: boolean;
}) {
  const [view, setView] = useState<ZoomView>(UNZOOMED);
  const content = useMemo(() => fittedSize(post, area), [post, area]);
  const { gesture, photoStyle, scale, x, y } = usePhotoZoom(area, content, setView);
  const zoom = useMemo<Zoom>(() => ({ scale, x, y }), [scale, x, y]);
  const placements = useMemo(() => placeLabels(post, objects, area, view), [post, objects, area, view]);

  return (
    <GestureDetector gesture={gesture}>
      <View className="flex-1 overflow-hidden">
        <Animated.View style={[{ flex: 1 }, photoStyle]}>
          <Image
            source={{ uri: postImageUrl(post.image_path) }}
            // The small copy, already loaded by the page before, until the full photo arrives.
            placeholder={{ uri: postImageUrl(post.preview_path) }}
            style={{ flex: 1 }}
            contentFit="contain"
            placeholderContentFit="contain"
            transition={150}
            accessibilityLabel="Full-size photo. Pinch or double tap to zoom."
          />
        </Animated.View>
        {showLabels
          ? placements.map((placement) => (
              // A new key when the name changes side, so no position from the old side is kept.
              <Label key={`${placement.object.id}-${placement.side}`} placement={placement} area={area} zoom={zoom} />
            ))
          : null}
      </View>
    </GestureDetector>
  );
}

/**
 * A post's full-size photo on a black background, which can be zoomed and moved. If the photo was
 * solved, the most notable objects in it are marked and named where there is room; tapping one
 * opens its page. The labels can be hidden.
 */
export function PhotoScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const post = usePost(id);
  const [area, setArea] = useState<LayoutRectangle | null>(null);
  const [showLabels, setShowLabels] = useState(true);

  const data = post.data;
  const labelled = useMemo(() => data?.objects.slice(0, MAX_LABELS) ?? [], [data]);

  return (
    <View className="flex-1 bg-black">
      <Stack.Screen
        options={{
          title: "",
          headerStyle: { backgroundColor: "black" },
          headerTintColor: "white",
          headerRight: () =>
            labelled.length > 0 ? (
              <Pressable
                onPress={() => setShowLabels((shown) => !shown)}
                accessibilityRole="switch"
                accessibilityState={{ checked: showLabels }}
                android_ripple={ripple.icon}
                className="min-h-[48px] justify-center px-[8px] ios:active:opacity-70"
              >
                <Text className="text-body font-semibold text-white">{showLabels ? "Hide labels" : "Show labels"}</Text>
              </Pressable>
            ) : null,
        }}
      />
      {data ? (
        <>
          <View className="flex-1" onLayout={(event) => setArea(event.nativeEvent.layout)}>
            {area ? <ZoomablePhoto post={data} area={area} objects={labelled} showLabels={showLabels} /> : null}
          </View>
          <View className="gap-[2px] px-[16px] py-[16px]">
            {data.target_id ? (
              <Text className="text-body font-semibold text-white" numberOfLines={1}>
                {data.target_name ?? data.target_designation}
              </Text>
            ) : null}
            <Text className="text-label text-white/70" numberOfLines={1}>
              {data.username ?? "unknown"} · {formatDate(data.created_at)}
            </Text>
          </View>
        </>
      ) : post.isPending ? (
        <ActivityIndicator className="mt-[48px]" color="white" />
      ) : (
        <Text className="p-[16px] text-body text-white">
          {post.isError ? post.error.message : "This photo couldn't be found."}
        </Text>
      )}
    </View>
  );
}
