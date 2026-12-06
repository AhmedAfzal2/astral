import { Image } from "expo-image";
import { Alert, Pressable, Text, View } from "react-native";
import { formatDate, formatDuration, formatLocation, formatPostedAgo, type Post, postImageUrl } from "../posts";

type Props = {
  post: Post;
  isOwn: boolean;
  onOpenImage: (post: Post) => void;
  /** Left out where the target or author page is already open. */
  onOpenTarget?: (post: Post) => void;
  onOpenAuthor?: (post: Post) => void;
  onToggleStar: (post: Post) => void;
  onDelete: (post: Post) => void;
  deleting?: boolean;
};

function exposureText(post: Post): string | null {
  if (post.sub_count === null || post.sub_exposure_s === null || post.total_exposure_s === null) return null;
  return `${post.sub_count} × ${post.sub_exposure_s}s (${formatDuration(post.total_exposure_s)} total)`;
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <Text className="text-sm text-zinc-700">
      <Text className="text-zinc-500">{label} </Text>
      {value}
    </Text>
  );
}

export function PostCard({ post, isOwn, onOpenImage, onOpenTarget, onOpenAuthor, onToggleStar, onDelete, deleting = false }: Props) {
  const confirmDelete = () =>
    Alert.alert("Delete this post?", "The photo and its details will be removed for everyone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => onDelete(post) },
    ]);

  return (
    <View className="border-b border-zinc-200 bg-white pb-4">
      <View className="flex-row items-center justify-between px-4 py-3">
        <Pressable
          onPress={onOpenAuthor ? () => onOpenAuthor(post) : undefined}
          disabled={!onOpenAuthor}
          accessibilityRole={onOpenAuthor ? "link" : "text"}
          className="flex-1 py-1"
        >
          <Text className="text-base font-semibold text-zinc-900">
            @{post.username ?? "unknown"}
            <Text className="font-normal text-zinc-500"> · {formatPostedAgo(post.created_at)}</Text>
          </Text>
        </Pressable>
        {isOwn ? (
          <Pressable onPress={confirmDelete} disabled={deleting} accessibilityRole="button" className="py-1 pl-4">
            <Text className={`text-sm font-medium ${deleting ? "text-zinc-400" : "text-red-600"}`}>
              {deleting ? "Deleting…" : "Delete"}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable onPress={() => onOpenImage(post)} accessibilityRole="imagebutton" accessibilityLabel="Open the full photo">
        <Image
          source={{ uri: postImageUrl(post.preview_path) }}
          style={{ width: "100%", aspectRatio: post.image_width / post.image_height, backgroundColor: "#09090b" }}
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
          className="flex-row items-center gap-1 px-2 py-2"
        >
          <Text className={`text-2xl ${post.starred ? "text-amber-500" : "text-zinc-400"}`}>{post.starred ? "★" : "☆"}</Text>
          <Text className="text-base text-zinc-700">{post.star_count}</Text>
        </Pressable>
      </View>

      <View className="gap-1 px-4">
        {post.target_id ? (
          <Pressable
            onPress={onOpenTarget ? () => onOpenTarget(post) : undefined}
            disabled={!onOpenTarget}
            accessibilityRole={onOpenTarget ? "link" : "text"}
            accessibilityHint={onOpenTarget ? "Opens this target and all its photos" : undefined}
          >
            <Text className={`text-lg font-semibold ${onOpenTarget ? "text-indigo-700" : "text-zinc-900"}`}>
              {post.target_name ?? post.target_designation}
            </Text>
            <Text className="text-sm text-zinc-500">
              {post.target_name ? `${post.target_designation} · ` : ""}
              {post.target_type_label}
            </Text>
          </Pressable>
        ) : null}
        {post.caption ? <Text className="pt-1 text-base text-zinc-900">{post.caption}</Text> : null}
        <View className="gap-0.5 pt-2">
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
      </View>
    </View>
  );
}
