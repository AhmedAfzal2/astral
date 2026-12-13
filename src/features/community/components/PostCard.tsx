import { Image } from "expo-image";
import { Ellipsis, Star } from "lucide-react-native";
import { Alert, Pressable, Text, View } from "react-native";
import { formatDec, formatRa, formatSize } from "@/shared/targets";
import { palette, withAlpha } from "@/shared/theme";
import { formatDate, formatDuration, formatLocation, formatPostedAgo, type Post, postImageUrl } from "../posts";
import { Avatar } from "./Avatar";

/** How many objects found in a photo are named in the feed before "+N". */
const FEED_OBJECTS = 2;

type Props = {
  post: Post;
  isOwn: boolean;
  onOpenImage: (post: Post) => void;
  /** Left out on the post page itself. */
  onOpenPost?: (post: Post) => void;
  /** The post page: every detail and every object found in the photo. The feed shows a summary. */
  detailed?: boolean;
  /** Left out where the target or author page is already open. */
  onOpenTarget?: (post: Post) => void;
  onOpenAuthor?: (post: Post) => void;
  /** Opens an object found in the photo; the object whose page is open is not a link. */
  onOpenObject: (targetId: string) => void;
  currentTargetId?: string | null;
  onToggleStar: (post: Post) => void;
  onDelete: (post: Post) => void;
  deleting?: boolean;
};

function totalExposure(post: Post): string | null {
  return post.total_exposure_s === null ? null : `${formatDuration(post.total_exposure_s)} total`;
}

function exposureText(post: Post): string | null {
  if (post.sub_count === null || post.sub_exposure_s === null || post.total_exposure_s === null) return null;
  return `${post.sub_count} × ${post.sub_exposure_s}s (${formatDuration(post.total_exposure_s)} total)`;
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <Text className="text-[15px] leading-5 text-white/70">
      <Text className="text-[15px] leading-5 text-white/50">{label} </Text>
      {value}
    </Text>
  );
}

function SolveStatus({ post }: { post: Post }) {
  if (post.solve_status === "failed") {
    return <Text className="text-[15px] leading-5 text-white/50">Couldn&apos;t work out where this is in the sky.</Text>;
  }
  return <Text className="text-[15px] leading-5 text-white/50">Finding the objects in this photo…</Text>;
}

/** One line naming a couple of the objects found in the photo, besides the post's own target. */
function ObjectsSummary({ post, onOpenPost }: Pick<Props, "post" | "onOpenPost">) {
  if (post.solve_status === "skipped") return null;
  if (post.solve_status !== "solved") return <SolveStatus post={post} />;
  const others = post.objects.filter((object) => object.id !== post.target_id);
  if (others.length === 0) return null;
  const named = others.slice(0, FEED_OBJECTS).map((object) => object.name).join(", ");
  const extra = others.length - FEED_OBJECTS;
  return (
    <Pressable
      onPress={onOpenPost ? () => onOpenPost(post) : undefined}
      disabled={!onOpenPost}
      accessibilityRole={onOpenPost ? "link" : "text"}
      accessibilityHint={onOpenPost ? "Opens the post with every object in the photo" : undefined}
      className="active:opacity-70"
    >
      <Text className="text-[15px] leading-5 text-white/70">
        <Text className="text-[15px] leading-5 text-white/50">Also in this photo </Text>
        {named}
        {extra > 0 ? <Text className="text-[15px] leading-5 text-white/50"> +{extra}</Text> : null}
      </Text>
    </Pressable>
  );
}

/** Every object found in the photo, each opening its page, and where the photo is in the sky. */
function SkyDetails({ post, onOpenObject, currentTargetId }: Pick<Props, "post" | "onOpenObject" | "currentTargetId">) {
  if (post.solve_status === "skipped") return null;
  if (post.solve_status !== "solved") return <SolveStatus post={post} />;
  return (
    <View className="gap-3">
      {post.objects.length > 0 ? (
        <View className="gap-2">
          <Text className="text-xs font-bold tracking-[2px] uppercase text-white/50">
            In this photo
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {post.objects.map((object) =>
              object.id === currentTargetId ? (
                <View key={object.id} className="rounded-full bg-cream px-3 py-1.5">
                  <Text className="text-xs leading-4 text-ink">
                    {object.name}
                  </Text>
                </View>
              ) : (
                <Pressable
                  key={object.id}
                  onPress={() => onOpenObject(object.id)}
                  accessibilityRole="link"
                  hitSlop={4}
                  className="rounded-full border border-white/25 px-3 py-1.5 active:opacity-70"
                >
                  <Text className="text-xs leading-4 text-white">{object.name}</Text>
                </Pressable>
              ),
            )}
          </View>
        </View>
      ) : (
        <Text className="text-[15px] leading-5 text-white/50">No catalogue objects in this photo.</Text>
      )}
      <View className="gap-0.5">
        <Detail
          label="Centre"
          value={post.sky_ra_deg !== null && post.sky_dec_deg !== null ? `${formatRa(post.sky_ra_deg)}, ${formatDec(post.sky_dec_deg)}` : null}
        />
        <Detail
          label="Field"
          value={
            post.field_width_deg !== null && post.field_height_deg !== null
              ? formatSize(post.field_width_deg * 60, post.field_height_deg * 60)
              : null
          }
        />
        <Detail label="Scale" value={post.pixel_scale_arcsec !== null ? `${post.pixel_scale_arcsec.toFixed(2)}″ per pixel` : null} />
      </View>
    </View>
  );
}

export function PostCard({
  post,
  isOwn,
  onOpenImage,
  onOpenPost,
  detailed = false,
  onOpenTarget,
  onOpenAuthor,
  onOpenObject,
  currentTargetId,
  onToggleStar,
  onDelete,
  deleting = false,
}: Props) {
  const openMenu = () =>
    Alert.alert("Your post", undefined, [
      {
        text: "Delete post",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete this post?", "The photo and its details will be removed for everyone.", [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: () => onDelete(post) },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);

  const gear = [post.telescope, post.camera, totalExposure(post)].filter(Boolean).join(" · ");

  return (
    <View className="pb-8">
      <View className="flex-row items-center px-4 pb-3">
        <Pressable
          onPress={onOpenAuthor ? () => onOpenAuthor(post) : undefined}
          disabled={!onOpenAuthor}
          accessibilityRole={onOpenAuthor ? "link" : "text"}
          className="flex-row items-center gap-2.5 active:opacity-70"
        >
          <Avatar path={post.avatar_path} username={post.username} size={32} />
          <Text className="text-base font-semibold text-white">{post.username ?? "unknown"}</Text>
        </Pressable>
        <Pressable
          onPress={onOpenPost ? () => onOpenPost(post) : undefined}
          disabled={!onOpenPost}
          accessibilityRole={onOpenPost ? "link" : "text"}
          accessibilityHint={onOpenPost ? "Opens this post" : undefined}
          className="flex-1 py-1 active:opacity-70"
        >
          <Text className="text-[15px] leading-5 text-white/50"> · {formatPostedAgo(post.created_at)}</Text>
        </Pressable>
        {isOwn ? (
          <Pressable
            onPress={openMenu}
            disabled={deleting}
            accessibilityRole="button"
            accessibilityLabel={deleting ? "Deleting post" : "Post options"}
            hitSlop={12}
            className="pl-4 active:opacity-70"
          >
            <Ellipsis color={deleting ? withAlpha(palette.white, 0.5) : withAlpha(palette.white, 0.7)} size={22} />
          </Pressable>
        ) : null}
      </View>

      <Pressable
        onPress={() => onOpenImage(post)}
        accessibilityRole="imagebutton"
        accessibilityLabel={post.objects.length > 0 ? "Open the full photo with labels" : "Open the full photo"}
      >
        <Image
          source={{ uri: postImageUrl(post.preview_path) }}
          style={{ width: "100%", aspectRatio: post.image_width / post.image_height, backgroundColor: palette.ink }}
          contentFit="contain"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      </Pressable>

      <View className="flex-row px-2 pt-1">
        <Pressable
          onPress={() => onToggleStar(post)}
          accessibilityRole="button"
          accessibilityState={{ selected: post.starred }}
          accessibilityLabel={post.starred ? "Remove your star" : "Star this photo"}
          hitSlop={8}
          className="flex-row items-center gap-1.5 px-2 py-2 active:opacity-70"
        >
          <Star
            size={24}
            color={post.starred ? palette.cream : withAlpha(palette.white, 0.7)}
            fill={post.starred ? palette.cream : "transparent"}
          />
          <Text className="text-[15px] leading-5 text-white/70">{post.star_count}</Text>
        </Pressable>
      </View>

      <View className="gap-1.5 px-4">
        {post.target_id ? (
          <Pressable
            onPress={onOpenTarget ? () => onOpenTarget(post) : undefined}
            disabled={!onOpenTarget}
            accessibilityRole={onOpenTarget ? "link" : "text"}
            accessibilityHint={onOpenTarget ? "Opens this target and all its photos" : undefined}
            className="active:opacity-70"
          >
            <Text className="text-base font-semibold text-white text-lg">
              {post.target_name ?? post.target_designation}
            </Text>
            <Text className="text-xs leading-4 text-white/50">
              {post.target_name ? `${post.target_designation} · ` : ""}
              {post.target_type_label}
            </Text>
          </Pressable>
        ) : null}
        {post.caption ? <Text className="text-[15px] leading-5 text-white">{post.caption}</Text> : null}

        {detailed ? (
          <View className="gap-4 pt-2">
            <View className="gap-0.5">
              <Detail label="Telescope or lens" value={post.telescope} />
              <Detail label="Camera" value={post.camera} />
              <Detail label="Focal length" value={post.focal_length_mm === null ? null : `${post.focal_length_mm} mm`} />
              <Detail label="Exposure" value={exposureText(post)} />
              <Detail label="Mount" value={post.mount} />
              <Detail label="Filters" value={post.filters} />
              <Detail label="Taken" value={post.captured_on ? formatDate(post.captured_on) : null} />
              <Detail
                label="Near"
                value={post.latitude !== null && post.longitude !== null ? formatLocation(post.latitude, post.longitude) : null}
              />
            </View>
            <SkyDetails post={post} onOpenObject={onOpenObject} currentTargetId={currentTargetId} />
          </View>
        ) : (
          <>
            {gear ? <Text className="text-[15px] leading-5 text-white/70">{gear}</Text> : null}
            <ObjectsSummary post={post} onOpenPost={onOpenPost} />
          </>
        )}
      </View>
    </View>
  );
}
