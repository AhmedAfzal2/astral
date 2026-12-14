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
import { Cover } from "../components/Cover";
import { FactGrid } from "../components/FactGrid";
import { PostList } from "../components/PostList";
import { useCoverHeader } from "../hooks/useCoverHeader";
import { useFeed, usePostCount } from "../posts";
import { palette } from "@/shared/theme";

const COVER_HEIGHT = 300;

function postCountText(count: number | undefined): string {
  if (count === undefined) return "";
  if (count === 0) return "No photos yet";
  return count === 1 ? "1 photo" : `${count} photos`;
}

/** One deep-sky object: its newest photo, its catalogue facts, then every photo of it. */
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
  const newest = useFeed({ targetId: id }).posts.at(0);
  const name = target.data ? targetName(target.data) : "";
  const { headerHeight, headerOptions, onScroll } = useCoverHeader(name, newest ? COVER_HEIGHT : 0);

  if (!target.data) {
    return (
      <View className="flex-1 justify-center gap-[16px] bg-char p-[24px]">
        <Stack.Screen options={{ title: "" }} />
        {target.isError ? (
          <>
            <Text className="text-body text-white/70">{target.error.message}</Text>
            <Button title="Try again" onPress={() => target.refetch()} />
          </>
        ) : (
          <ActivityIndicator color={palette.white} />
        )}
      </View>
    );
  }

  const value = target.data;
  const constellation = value.constellation ? constellationName(value.constellation) : null;
  const heading = (
    <View className="gap-[2px] px-[16px]">
      <Text className="text-display font-bold text-white">{name}</Text>
      <Text className="text-label text-white/70">{targetCatalogueLabel(value)}</Text>
    </View>
  );
  const header = (
    <View className="pb-[12px]">
      {newest ? (
        <Cover path={newest.preview_path} height={COVER_HEIGHT} fade>
          {heading}
        </Cover>
      ) : (
        <View style={{ paddingTop: headerHeight }}>{heading}</View>
      )}
      <View className="gap-[8px] px-[16px] pt-[12px]">
        <Text className="text-body text-white/70">
          {constellation ? `${value.type_label} in ${constellation}.` : `${value.type_label}.`}
          {value.common_names.length > 1 ? ` Also called ${value.common_names.slice(1).join(", ")}.` : ""}
        </Text>
        <FactGrid
          facts={[
            { label: "Magnitude", value: formatMagnitude(value.magnitude, value.magnitude_band) },
            { label: "Size", value: formatSize(value.major_axis_arcmin, value.minor_axis_arcmin) },
            { label: "Right ascension", value: formatRa(value.ra_deg) },
            { label: "Declination", value: formatDec(value.dec_deg) },
          ]}
        />
        <Text className="pt-[12px] text-heading font-semibold text-white">{postCountText(count.data)}</Text>
      </View>
    </View>
  );

  return (
    <>
      <Stack.Screen options={headerOptions} />
      <PostList
        filters={{ targetId: id }}
        columns={3}
        header={header}
        emptyText={`Be the first to share a photo of ${name}.`}
        onRefresh={() => count.refetch()}
        onScroll={onScroll}
        headerHeight={headerHeight}
      />
    </>
  );
}
