import { router } from "expo-router";

/** Opens community screens. */
export const openCommunity = {
  post: (id: string) => router.push({ pathname: "/community/post/[id]", params: { id } }),
  photo: (postId: string) => router.push({ pathname: "/community/photo/[id]", params: { id: postId } }),
  target: (id: string) => router.push({ pathname: "/community/target/[id]", params: { id } }),
  user: (id: string) => router.push({ pathname: "/community/user/[id]", params: { id } }),
};
