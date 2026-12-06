import { Image } from "expo-image";
import { Stack, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { ActivityIndicator, type LayoutRectangle, PixelRatio, Pressable, Text, View } from "react-native";
import { openCommunity } from "../navigation";
import { type PhotoObject, type Post, postImageUrl, usePost } from "../posts";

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
type Placement = { object: PhotoObject; left: number; top: number; side: Side | null };

/**
 * Where an object sits on screen. The photo is scaled to fit the area and centred; object
 * positions are in the photo's pixels with the centre of the first pixel at 1, 1.
 */
function screenPosition(post: Post, object: PhotoObject, area: LayoutRectangle) {
  const scale = Math.min(area.width / post.image_width, area.height / post.image_height);
  return {
    left: (area.width - post.image_width * scale) / 2 + (object.x - 0.5) * scale,
    top: (area.height - post.image_height * scale) / 2 + (object.y - 0.5) * scale,
  };
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/**
 * Every marker is drawn. Then, most notable objects first, each name goes on the side of its
 * marker where it covers no marker or name, preferring the side facing the middle of the photo.
 * If neither side is free, only the marker is drawn.
 */
function placeLabels(post: Post, objects: PhotoObject[], area: LayoutRectangle): Placement[] {
  const fontScale = PixelRatio.getFontScale();
  const positions = objects.map((object) => screenPosition(post, object, area));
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
    const side =
      sides.find((candidate) => {
        const tag = tags[candidate];
        return tag.x >= 0 && tag.x + tag.width <= area.width && !taken.some((box) => overlaps(box, tag));
      }) ?? null;
    if (side) taken.push(tags[side]);
    return { object, left, top, side };
  });
}

function Label({ placement: { object, left, top, side }, area }: { placement: Placement; area: LayoutRectangle }) {
  return (
    <Pressable
      onPress={() => openCommunity.target(object.id)}
      accessibilityRole="link"
      accessibilityLabel={`${object.name}, ${object.type_label}`}
      hitSlop={6}
      className="absolute items-center"
      style={{
        top: top - MARKER_SIZE / 2,
        ...(side === "left" ? { right: area.width - left - MARKER_SIZE / 2 } : { left: left - MARKER_SIZE / 2 }),
        flexDirection: side === "left" ? "row-reverse" : "row",
      }}
    >
      <View
        className="rounded-full border-2 border-amber-300"
        style={{ width: MARKER_SIZE, height: MARKER_SIZE }}
      />
      {side ? (
        <Text
          className="mx-1 rounded bg-black/60 px-1.5 py-0.5 text-xs font-medium text-amber-200"
          numberOfLines={1}
        >
          {object.name}
        </Text>
      ) : null}
    </Pressable>
  );
}

/**
 * A post's full-size photo on a black background. If the photo was solved, the most notable
 * objects in it are marked and named where there is room; tapping one opens its page. The labels
 * can be hidden.
 */
export function PhotoScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const post = usePost(id);
  const [area, setArea] = useState<LayoutRectangle | null>(null);
  const [showLabels, setShowLabels] = useState(true);

  const data = post.data;
  const labelled = useMemo(() => data?.objects.slice(0, MAX_LABELS) ?? [], [data]);
  const placements = useMemo(
    () => (data && area ? placeLabels(data, labelled, area) : []),
    [data, labelled, area],
  );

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
                hitSlop={8}
              >
                <Text className="text-base font-medium text-white">{showLabels ? "Hide labels" : "Show labels"}</Text>
              </Pressable>
            ) : null,
        }}
      />
      {data ? (
        <View className="flex-1" onLayout={(event) => setArea(event.nativeEvent.layout)}>
          <Image
            source={{ uri: postImageUrl(data.image_path) }}
            style={{ flex: 1 }}
            contentFit="contain"
            transition={150}
            accessibilityLabel="Full-size photo"
          />
          {showLabels && area
            ? placements.map((placement) => <Label key={placement.object.id} placement={placement} area={area} />)
            : null}
        </View>
      ) : post.isPending ? (
        <ActivityIndicator className="mt-12" color="white" />
      ) : (
        <Text className="p-6 text-base text-white">
          {post.isError ? post.error.message : "This photo couldn't be found."}
        </Text>
      )}
    </View>
  );
}
