import { randomUUID } from "expo-crypto";
import { authErrorMessage, type Result } from "@/shared/auth";
import { supabase } from "@/shared/backend/supabase";
import type { PreparedImage } from "./prepareImage";
import type { FeedCursor, FeedFilters, Post, ProfileTotals } from "./types";
import type { PostDetails } from "./validation";

const BUCKET = "post-images";
export const FEED_PAGE_SIZE = 20;

function failure(error: unknown): { ok: false; message: string; code?: string } {
  const code = (error as { code?: unknown } | null)?.code;
  return { ok: false, message: authErrorMessage(error), code: typeof code === "string" ? code : undefined };
}

/** Public link of a post image. Names are random, so links can't be guessed. */
export function postImageUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Location comes back as Postgres numeric, which arrives as text. */
function fromRow(post: Post): Post {
  return {
    ...post,
    latitude: post.latitude === null ? null : Number(post.latitude),
    longitude: post.longitude === null ? null : Number(post.longitude),
  };
}

export async function fetchFeed(cursor: FeedCursor, filters: FeedFilters = {}): Promise<Result<Post[]>> {
  const { data, error } = await supabase.rpc("feed_posts", {
    before_created_at: cursor?.createdAt ?? null,
    before_id: cursor?.id ?? null,
    target: filters.targetId ?? null,
    category: filters.category ?? null,
    equipment: filters.equipment?.trim() || null,
    author: filters.authorId ?? null,
    max_results: FEED_PAGE_SIZE,
  });
  if (error) return failure(error);
  return { ok: true, value: (data as Post[]).map(fromRow) };
}

/** One post, or null if it doesn't exist (for example it was deleted). */
export async function fetchPost(id: string): Promise<Result<Post | null>> {
  const { data, error } = await supabase.rpc("feed_posts", { post: id, max_results: 1 });
  if (error) return failure(error);
  const [post] = data as Post[];
  return { ok: true, value: post ? fromRow(post) : null };
}

export type NewPost = PostDetails & {
  target_id: string | null;
  /** Send the photo to be plate solved, to find where in the sky it is. */
  solve_requested: boolean;
  /** Already rounded to one decimal place, or null to leave the location out. */
  latitude: number | null;
  longitude: number | null;
};

/**
 * Uploads both images into the user's folder, then saves the post. If saving fails, the
 * uploaded images are removed again so nothing is left behind.
 */
export async function createPost(
  userId: string,
  post: NewPost,
  images: { full: PreparedImage; preview: PreparedImage },
): Promise<Result<string>> {
  const id = randomUUID();
  const imagePath = `${userId}/${id}.jpg`;
  const previewPath = `${userId}/${id}_preview.jpg`;
  const storage = supabase.storage.from(BUCKET);

  const uploaded: string[] = [];
  for (const [path, image] of [
    [imagePath, images.full],
    [previewPath, images.preview],
  ] as const) {
    const { error } = await storage.upload(path, image.bytes, { contentType: "image/jpeg", upsert: false });
    if (error) {
      if (uploaded.length > 0) await storage.remove(uploaded);
      return failure(error);
    }
    uploaded.push(path);
  }

  const { error } = await supabase.from("posts").insert({
    id,
    ...post,
    image_path: imagePath,
    preview_path: previewPath,
    image_width: images.full.width,
    image_height: images.full.height,
  });
  if (error) {
    await storage.remove(uploaded);
    return failure(error);
  }
  return { ok: true, value: id };
}

/**
 * How many posts show a target (tagged by the author or found in the photo) or are by a person.
 */
export async function countPosts(filters: Pick<FeedFilters, "targetId" | "authorId">): Promise<Result<number>> {
  const { data, error } = await supabase.rpc("count_posts", {
    target: filters.targetId ?? null,
    author: filters.authorId ?? null,
  });
  return error ? failure(error) : { ok: true, value: data as number };
}

/** A person's photos, different objects, total exposure and stars received. */
export async function fetchProfileTotals(userId: string): Promise<Result<ProfileTotals>> {
  const { data, error } = await supabase
    .from("posts")
    .select("target_id, total_exposure_s, reactions(count)")
    .eq("user_id", userId);
  if (error) return failure(error);
  return {
    ok: true,
    value: {
      photos: data.length,
      objects: new Set(data.map((post) => post.target_id).filter(Boolean)).size,
      exposureSeconds: data.reduce((sum, post) => sum + (post.total_exposure_s ?? 0), 0),
      stars: data.reduce((sum, post) => sum + (post.reactions[0]?.count ?? 0), 0),
    },
  };
}

/** Stars a post, or takes the star back. Doing either twice has the same result as once. */
export async function setStar(postId: string, starred: boolean): Promise<Result> {
  if (starred) {
    const { error } = await supabase.from("reactions").insert({ post_id: postId, type: "star" });
    if (error && error.code !== "23505") return failure(error);
  } else {
    const { error } = await supabase.from("reactions").delete().eq("post_id", postId).eq("type", "star");
    if (error) return failure(error);
  }
  return { ok: true, value: undefined };
}

/**
 * Deletes one of the user's posts, then its images. If removing the images fails (for example
 * the connection drops), the post is still gone; the files are no longer linked from anywhere.
 */
export async function deletePost(post: Pick<Post, "id" | "image_path" | "preview_path">): Promise<Result> {
  const { data, error } = await supabase.from("posts").delete().eq("id", post.id).select("id");
  if (error) return failure(error);
  if (data.length === 0) return { ok: false, message: "This post was already deleted, or isn't yours." };
  await supabase.storage.from(BUCKET).remove([post.image_path, post.preview_path]);
  return { ok: true, value: undefined };
}
