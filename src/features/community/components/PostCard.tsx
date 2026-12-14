import { Image } from "expo-image";
import { Star } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";
import { formatDuration, formatPostedAgo, type Post, postImageUrl } from "../posts";
import { Avatar } from "./Avatar";

type Props = {
  post: Post;
  onOpenPost: (post: Post) => void;
  onOpenTarget: (post: Post) => void;
  onOpenAuthor: (post: Post) => void;
  onToggleStar: (post: Post) => void;
};

/** The photo's object, or its caption when no object was picked. Nothing when it has neither. */
function PostTitle({ post, onOpenTarget }: Pick<Props, "post" | "onOpenTarget">) {
  if (!post.target_id) {
    return post.caption ? (
      <Text className="text-body text-white" numberOfLines={2}>
        {post.caption}
      </Text>
    ) : null;
  }
  return (
    <Pressable
      onPress={() => onOpenTarget(post)}
      accessibilityRole="link"
      accessibilityHint="Opens this object and all its photos"
      android_ripple={ripple.row}
      hitSlop={10}
      className="ios:active:opacity-70"
    >
      <Text className="text-heading font-semibold text-white" numberOfLines={1}>
        {post.target_name ?? post.target_designation}
        {post.target_name ? (
          <Text className="text-label font-normal text-white/50">{`  ${post.target_designation}`}</Text>
        ) : null}
      </Text>
    </Pressable>
  );
}

/** A post in a list: the photo, with a short summary under it. */
export function PostCard({ post, onOpenPost, onOpenTarget, onOpenAuthor, onToggleStar }: Props) {
  const exposure = post.total_exposure_s === null ? null : formatDuration(post.total_exposure_s);
  const gear = [post.telescope, post.camera, exposure].filter(Boolean).join(" · ");

  return (
    <View className="pb-[32px]">
      <Pressable
        onPress={() => onOpenPost(post)}
        accessibilityRole="imagebutton"
        accessibilityLabel={`Photo of ${post.target_name ?? post.target_designation ?? "the sky"} by ${post.username ?? "unknown"}`}
        accessibilityHint="Opens this post"
        android_ripple={ripple.photo}
        className="ios:active:opacity-70"
      >
        <Image
          source={{ uri: postImageUrl(post.preview_path) }}
          style={{ width: "100%", aspectRatio: post.image_width / post.image_height, backgroundColor: palette.ink }}
          contentFit="contain"
          transition={150}
          accessibilityIgnoresInvertColors
        />
      </Pressable>

      <View className="gap-[8px] px-[16px] pt-[14px]">
        <View className="flex-row items-center gap-[8px]">
          <Pressable
            onPress={() => onOpenAuthor(post)}
            accessibilityRole="link"
            android_ripple={ripple.row}
            hitSlop={10}
            className="flex-row items-center gap-[8px] ios:active:opacity-70"
          >
            <Avatar path={post.avatar_path} username={post.username} size={28} />
            <Text className="text-label font-semibold text-white">{post.username ?? "unknown"}</Text>
          </Pressable>
          <Text className="flex-1 text-label text-white/50">{formatPostedAgo(post.created_at)}</Text>
          <Pressable
            onPress={() => onToggleStar(post)}
            accessibilityRole="button"
            accessibilityState={{ selected: post.starred }}
            accessibilityLabel={post.starred ? "Remove your star" : "Star this photo"}
            accessibilityValue={{ text: `${post.star_count}` }}
            android_ripple={ripple.icon}
            hitSlop={14}
            className="flex-row items-center gap-[6px] ios:active:opacity-70"
          >
            <Star
              size={20}
              color={post.starred ? palette.cream : withAlpha(palette.white, 0.7)}
              fill={post.starred ? palette.cream : "transparent"}
            />
            <Text className="text-label text-white/70">{post.star_count}</Text>
          </Pressable>
        </View>
        <PostTitle post={post} onOpenTarget={onOpenTarget} />
        {gear ? (
          <Text className="text-label text-white/70" numberOfLines={1}>
            {gear}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
