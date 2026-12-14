import type { TargetCategory } from "@/shared/targets";

/** A post as shown in the feed (a row of public.feed_posts). */
export type Post = {
  id: string;
  created_at: string;
  user_id: string;
  username: string | null;
  /** The author's profile photo, or null for none. */
  avatar_path: string | null;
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
  solve_status: SolveStatus;
  /** Where the photo points (J2000) and how much sky it covers, once solved. */
  sky_ra_deg: number | null;
  sky_dec_deg: number | null;
  field_width_deg: number | null;
  field_height_deg: number | null;
  pixel_scale_arcsec: number | null;
  /** Catalogue objects inside the photo, most notable first. */
  objects: PhotoObject[];
};

/**
 * A catalogue object found in a photo, with its position in the uploaded image in pixels (FITS
 * convention: the centre of the top-left pixel is 1, 1).
 */
export type PhotoObject = { id: string; name: string; type_label: string; x: number; y: number };

/**
 * Plate solving progress: waiting to be sent, being sent, sent to Astrometry.net, done, given
 * up, or not asked for. Photos solved by Steersman go from being sent straight to done.
 */
export type SolveStatus = "pending" | "submitting" | "submitted" | "solved" | "failed" | "skipped";

/** Everything a person has shared, added up. */
export type ProfileTotals = { photos: number; objects: number; exposureSeconds: number; stars: number };

export type FeedFilters = {
  targetId?: string | null;
  category?: TargetCategory | null;
  equipment?: string | null;
  authorId?: string | null;
};

/** Where the next page starts: the last post already shown. */
export type FeedCursor = { createdAt: string; id: string } | null;
