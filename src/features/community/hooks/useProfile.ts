import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchProfile, updateProfile, useAuth } from "@/shared/auth";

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

/** Saves the signed-in user's username and bio, then shows the change everywhere. */
export function useUpdateProfile(userId: string) {
  const queryClient = useQueryClient();
  const { setProfile } = useAuth();
  return useMutation({
    mutationFn: async (changes: { username: string; bio: string }) => {
      const result = await updateProfile(userId, changes);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    onSuccess: (profile) => {
      setProfile(profile);
      queryClient.setQueryData([PROFILE_KEY, userId], profile);
      return queryClient.invalidateQueries({ queryKey: ["feed"] });
    },
  });
}
