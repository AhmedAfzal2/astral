import { ChevronRight, Star } from "lucide-react-native";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import { formatDec, formatRa, formatSize } from "@/shared/targets";
import { palette, withAlpha } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";
import { formatDate, formatDuration, formatLocation, type Post } from "../posts";
import { Avatar } from "./Avatar";
import { type Fact, FactGrid } from "./FactGrid";

/** How many objects found in a photo are listed before "Show all". */
const SHORT_LIST = 3;

type Props = {
  post: Post;
  onOpenTarget: (post: Post) => void;
  onOpenAuthor: (post: Post) => void;
  /** Opens an object found in the photo. */
  onOpenObject: (targetId: string) => void;
  onToggleStar: (post: Post) => void;
};

function exposureText(post: Post): string | null {
  if (post.sub_count === null || post.sub_exposure_s === null || post.total_exposure_s === null) return null;
  return `${post.sub_count} × ${post.sub_exposure_s}s, ${formatDuration(post.total_exposure_s)} total`;
}

function howTaken(post: Post): Fact[] {
  return [
    { label: "Telescope or lens", value: post.telescope },
    { label: "Camera", value: post.camera },
    { label: "Exposure", value: exposureText(post) },
    { label: "Focal length", value: post.focal_length_mm === null ? null : `${post.focal_length_mm} mm` },
    { label: "Mount", value: post.mount },
    { label: "Filters", value: post.filters },
    { label: "Taken", value: post.captured_on ? formatDate(post.captured_on) : null },
    {
      label: "Near",
      value: post.latitude !== null && post.longitude !== null ? formatLocation(post.latitude, post.longitude) : null,
    },
  ];
}

function skyPosition(post: Post): Fact[] {
  return [
    {
      label: "Centre",
      value:
        post.sky_ra_deg !== null && post.sky_dec_deg !== null
          ? `${formatRa(post.sky_ra_deg)}, ${formatDec(post.sky_dec_deg)}`
          : null,
    },
    {
      label: "Field",
      value:
        post.field_width_deg !== null && post.field_height_deg !== null
          ? formatSize(post.field_width_deg * 60, post.field_height_deg * 60)
          : null,
    },
    { label: "Scale", value: post.pixel_scale_arcsec !== null ? `${post.pixel_scale_arcsec.toFixed(2)}″ per pixel` : null },
  ];
}

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="pb-[4px] pt-[24px] text-heading font-semibold text-white" accessibilityRole="header">
      {children}
    </Text>
  );
}

/** The other objects found in the photo, each opening its page. */
function FoundObjects({ post, onOpenObject }: Pick<Props, "post" | "onOpenObject">) {
  const [showAll, setShowAll] = useState(false);
  const others = post.objects.filter((object) => object.id !== post.target_id);
  if (others.length === 0) return null;
  const shown = showAll ? others : others.slice(0, SHORT_LIST);
  return (
    <View>
      <SectionTitle>{post.target_id ? "Also in this photo" : "In this photo"}</SectionTitle>
      {shown.map((object) => (
        <Pressable
          key={object.id}
          onPress={() => onOpenObject(object.id)}
          accessibilityRole="link"
          android_ripple={ripple.row}
          className="min-h-[48px] flex-row items-center gap-[8px] border-b border-white/10 ios:active:opacity-70"
        >
          <Text className="flex-1 text-body text-white" numberOfLines={1}>
            {object.name}
          </Text>
          <Text className="max-w-[45%] text-label text-white/50" numberOfLines={1}>
            {object.type_label}
          </Text>
          <ChevronRight size={18} color={withAlpha(palette.white, 0.5)} />
        </Pressable>
      ))}
      {others.length > shown.length ? (
        <View className="-ml-[8px] items-start pt-[4px]">
          <Button title={`Show all ${others.length}`} variant="link" onPress={() => setShowAll(true)} />
        </View>
      ) : null}
    </View>
  );
}

function SolvedSky({ post, onOpenObject }: Pick<Props, "post" | "onOpenObject">) {
  if (post.solve_status === "skipped") return null;
  if (post.solve_status !== "solved") {
    return (
      <Text className="pt-[24px] text-label text-white/50">
        {post.solve_status === "failed"
          ? "Couldn't work out where this is in the sky."
          : "Finding the objects in this photo…"}
      </Text>
    );
  }
  return (
    <>
      <FoundObjects post={post} onOpenObject={onOpenObject} />
      <SectionTitle>Where it is in the sky</SectionTitle>
      <FactGrid facts={skyPosition(post)} />
    </>
  );
}

/** Everything about a post under its photo: the object, who took it, how, and what else is in it. */
export function PostDetails({ post, onOpenTarget, onOpenAuthor, onOpenObject, onToggleStar }: Props) {
  const taken = howTaken(post);
  // Beside the object's name, or beside the author when no object was picked.
  const stars = (
    <Pressable
      onPress={() => onToggleStar(post)}
      accessibilityRole="button"
      accessibilityState={{ selected: post.starred }}
      accessibilityLabel={post.starred ? "Remove your star" : "Star this photo"}
      accessibilityValue={{ text: `${post.star_count}` }}
      android_ripple={ripple.icon}
      hitSlop={12}
      className="flex-row items-center gap-[6px] pt-[2px] ios:active:opacity-70"
    >
      <Star
        size={24}
        color={post.starred ? palette.cream : palette.white}
        fill={post.starred ? palette.cream : "transparent"}
      />
      <Text className="text-body text-white/70">{post.star_count}</Text>
    </Pressable>
  );
  return (
    <View className="px-[16px] pb-[40px] pt-[16px]">
      {post.target_id ? (
        <View className="flex-row items-start gap-[16px] pb-[16px]">
          <Pressable
            onPress={() => onOpenTarget(post)}
            accessibilityRole="link"
            accessibilityHint="Opens this object and all its photos"
            android_ripple={ripple.row}
            className="flex-1 gap-[2px] ios:active:opacity-70"
          >
            <Text className="text-display font-bold text-white">{post.target_name ?? post.target_designation}</Text>
            <Text className="text-label text-white/70">
              {post.target_name ? `${post.target_designation} · ` : ""}
              {post.target_type_label}
            </Text>
          </Pressable>
          {stars}
        </View>
      ) : null}

      <View className="flex-row items-center gap-[16px]">
        <Pressable
          onPress={() => onOpenAuthor(post)}
          accessibilityRole="link"
          android_ripple={ripple.row}
          hitSlop={8}
          className="flex-row items-center gap-[10px] ios:active:opacity-70"
        >
          <Avatar path={post.avatar_path} username={post.username} size={32} />
          <Text className="text-body font-semibold text-white">{post.username ?? "unknown"}</Text>
        </Pressable>
        <Text className="flex-1 text-right text-label text-white/50">{formatDate(post.created_at)}</Text>
        {post.target_id ? null : stars}
      </View>

      {post.caption ? <Text className="pt-[16px] text-body text-white">{post.caption}</Text> : null}

      {taken.some((fact) => fact.value) ? (
        <>
          <SectionTitle>How it was taken</SectionTitle>
          <FactGrid facts={taken} />
        </>
      ) : null}
      <SolvedSky post={post} onOpenObject={onOpenObject} />
    </View>
  );
}
