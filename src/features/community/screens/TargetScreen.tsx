import { useQuery } from "@tanstack/react-query";
import { Stack, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Text, View } from "react-native";
import { Button } from "@/features/auth/components";
import {
  constellationName,
  fetchTarget,
  formatDec,
  formatMagnitude,
  formatRa,
  formatSize,
  targetCatalogueLabel,
  targetName,
} from "@/shared/targets";
import { PostList } from "../components/PostList";
import { usePostCount } from "../posts";
import { palette } from "@/shared/theme";

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View className="flex-row">
      <View className="w-36">
        <Text className="text-sm text-white/50">{label}</Text>
      </View>
      <View className="flex-1">
        <Text className="text-sm text-white">{value}</Text>
      </View>
    </View>
  );
}

function postCountText(count: number | undefined): string {
  if (count === undefined) return "";
  return count === 1 ? "1 photo" : `${count} photos`;
}

/** One deep-sky object: its catalogue facts, then every photo of it, newest first. */
export function TargetScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const target = useQuery({
    queryKey: ["targets", "byId", id],
    queryFn: async () => {
      const result = await fetchTarget(id);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    staleTime: Infinity,
  });
  const count = usePostCount({ targetId: id });

  if (!target.data) {
    return (
      <View className="flex-1 justify-center gap-4 bg-char p-6">
        <Stack.Screen options={{ title: "" }} />
        {target.isError ? (
          <>
            <Text className="text-base text-white/70">{target.error.message}</Text>
            <Button title="Try again" onPress={() => target.refetch()} />
          </>
        ) : (
          <ActivityIndicator color={palette.white} />
        )}
      </View>
    );
  }

  const value = target.data;
  const name = targetName(value);
  const header = (
    <View className="gap-3 border-b border-white/10 bg-char p-4">
      <View>
        <Text className="text-2xl font-bold text-white">{name}</Text>
        <Text className="text-base text-white/50">{targetCatalogueLabel(value)}</Text>
        {value.common_names.length > 1 ? (
          <Text className="pt-1 text-sm text-white/50">Also called {value.common_names.slice(1).join(", ")}</Text>
        ) : null}
      </View>
      <View className="gap-1">
        <Fact label="Type" value={value.type_label} />
        <Fact label="Constellation" value={value.constellation ? constellationName(value.constellation) : null} />
        <Fact label="Magnitude" value={formatMagnitude(value.magnitude, value.magnitude_band)} />
        <Fact label="Size" value={formatSize(value.major_axis_arcmin, value.minor_axis_arcmin)} />
        <Fact label="Right ascension" value={formatRa(value.ra_deg)} />
        <Fact label="Declination" value={formatDec(value.dec_deg)} />
      </View>
      <Text className="pt-2 text-lg font-semibold text-white">{postCountText(count.data)}</Text>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: name }} />
      <PostList
        filters={{ targetId: id }}
        header={header}
        emptyText={`No photos of ${name} yet.`}
        onRefresh={() => count.refetch()}
      />
    </>
  );
}
