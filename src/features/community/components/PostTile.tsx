import { Image } from "expo-image";
import { Star } from "lucide-react-native";
import { Pressable, Text, View } from "react-native";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";
import { type Post, postImageUrl } from "../posts";

type Props = {
  post: Post;
  width: number;
  /** Shows the object's name and the stars under the photo. */
  captioned: boolean;
  onOpenPost: (post: Post) => void;
};

/** A post in a grid of photos. */
export function PostTile({ post, width, captioned, onOpenPost }: Props) {
  const name = post.target_name ?? post.target_designation;
  return (
    <Pressable
      onPress={() => onOpenPost(post)}
      accessibilityRole="imagebutton"
      accessibilityLabel={`Photo of ${name ?? "the sky"} by ${post.username ?? "unknown"}, ${post.star_count} stars`}
      accessibilityHint="Opens this post"
      android_ripple={ripple.photo}
      style={{ width }}
      className="ios:active:opacity-70"
    >
      <Image
        source={{ uri: postImageUrl(post.preview_path) }}
        style={{ width, height: captioned ? width * 0.7 : width, backgroundColor: palette.ink }}
        contentFit="cover"
        transition={150}
        accessibilityIgnoresInvertColors
      />
      {captioned ? (
        <View className="flex-row items-center gap-[8px] px-[12px] pb-[12px] pt-[8px]">
          <Text className="flex-1 text-label text-white" numberOfLines={1}>
            {name ?? post.caption}
          </Text>
          <View className="flex-row items-center gap-[4px]">
            <Text className="text-caption text-white/50">{post.star_count}</Text>
            <Star size={12} color={withAlpha(palette.white, 0.5)} fill={withAlpha(palette.white, 0.5)} />
          </View>
        </View>
      ) : null}
    </Pressable>
  );
}
