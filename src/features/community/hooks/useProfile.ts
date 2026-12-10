import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchProfile, type Profile, removeAvatar, setAvatar, updateProfile, useAuth } from "@/shared/auth";
import { prepareAvatar } from "../posts";

const PROFILE_KEY = "profile";

export function useProfile(userId: string) {
  return useQuery({
    queryKey: [PROFILE_KEY, userId],
    queryFn: async () => {
      const result = await fetchProfile(userId);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
  });
}

/** Shows a saved profile everywhere: the signed-in state, the profile page and posts. */
function useProfileSaved(userId: string) {
  const queryClient = useQueryClient();
  const { setProfile } = useAuth();
  return (profile: Profile) => {
    setProfile(profile);
    queryClient.setQueryData([PROFILE_KEY, userId], profile);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ["feed"] }),
      queryClient.invalidateQueries({ queryKey: ["post"] }),
    ]);
  };
}

/** Saves the signed-in user's username and bio. */
export function useUpdateProfile(userId: string) {
  const saved = useProfileSaved(userId);
  return useMutation({
    mutationFn: async (changes: { username: string; bio: string }) => {
      const result = await updateProfile(userId, changes);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    onSuccess: saved,
  });
}

/**
 * Sets the signed-in user's profile photo from a photo on the phone (`uri`), or removes it
 * (`uri` null).
 */
export function useChangeAvatar(userId: string, currentPath: string | null) {
  const saved = useProfileSaved(userId);
  return useMutation({
    mutationFn: async (uri: string | null) => {
      if (uri === null) {
        const removed = await removeAvatar(userId, currentPath);
        if (!removed.ok) throw new Error(removed.message);
        return removed.value;
      }
      const photo = await prepareAvatar(uri).catch(() => {
        throw new Error("This photo couldn't be read. Try another one.");
      });
      const result = await setAvatar(userId, currentPath, photo.bytes);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    onSuccess: saved,
  });
}
