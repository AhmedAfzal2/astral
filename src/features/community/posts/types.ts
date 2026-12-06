import type { TargetCategory } from "@/shared/targets";

/** A post as shown in the feed (a row of public.feed_posts). */
export type Post = {
  id: string;
  created_at: string;
  user_id: string;
  username: string | null;
  target_id: string | null;
  target_designation: string | null;
  target_name: string | null;
  target_type_label: string | null;
  target_category: TargetCategory | null;
  caption: string | null;
  image_path: string;
  preview_path: string;
  image_width: number;
  image_height: number;
  telescope: string | null;
  camera: string | null;
  mount: string | null;
  filters: string | null;
  focal_length_mm: number | null;
  sub_exposure_s: number | null;
  sub_count: number | null;
  total_exposure_s: number | null;
  captured_on: string | null;
  latitude: number | null;
  longitude: number | null;
  star_count: number;
  /** Whether the signed-in user starred this post. */
  starred: boolean;
};

export type FeedFilters = {
  targetId?: string | null;
  category?: TargetCategory | null;
  equipment?: string | null;
  authorId?: string | null;
};

/** Where the next page starts: the last post already shown. */
export type FeedCursor = { createdAt: string; id: string } | null;
