import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { TextField } from "@/features/auth/components";
import { constellationName, searchTargets, type Target, targetCatalogueLabel, targetName } from "@/shared/targets";
import { useDebouncedValue } from "../hooks/useDebouncedValue";
import { palette } from "@/shared/theme";
import { ripple } from "@/shared/theme/ripple";

type Props = {
  label: string;
  value: Target | null;
  onChange: (target: Target | null) => void;
  placeholder?: string;
};

/** Pick a target by typing a catalogue number or name ("m42", "orion"). */
export function TargetPicker({ label, value, onChange, placeholder = "Search, e.g. M42 or Orion Nebula" }: Props) {
  const [query, setQuery] = useState("");
  const search = useDebouncedValue(query.trim());
  const results = useQuery({
    queryKey: ["targets", "search", search],
    queryFn: async () => {
      const result = await searchTargets(search, 8);
      if (!result.ok) throw new Error(result.message);
      return result.value;
    },
    enabled: value === null && search !== "",
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
  const settled = search === query.trim() && !results.isFetching && !results.isPlaceholderData;

  if (value) {
    return (
      <View className="gap-[6px]">
        <Text className="text-label font-medium text-white/80">{label}</Text>
        <View className="flex-row items-center justify-between rounded-[12px] border border-white/25 px-[14px] py-[10px]">
          <View className="flex-1">
            <Text className="text-body font-semibold text-white">{targetName(value)}</Text>
            <Text className="text-label text-white/50">
              {targetCatalogueLabel(value)} · {value.type_label}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              onChange(null);
              setQuery("");
            }}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${targetName(value)}`}
            android_ripple={ripple.row}
            className="min-h-[48px] justify-center px-[12px] ios:active:opacity-70"
          >
            <Text className="text-body font-semibold text-cream">Change</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-[8px]">
      <TextField
        label={label}
        value={query}
        onChangeText={setQuery}
        placeholder={placeholder}
        autoCapitalize="none"
        autoCorrect={false}
        error={results.isError ? results.error.message : null}
      />
      {results.isFetching ? <ActivityIndicator color={palette.white} /> : null}
      {search !== "" && settled && results.data?.length === 0 ? (
        <Text className="text-label text-white/50">No match. Check the spelling, or leave this empty.</Text>
      ) : null}
      {search !== "" && query.trim() !== "" ? results.data?.map((target) => (
        <Pressable
          key={target.id}
          onPress={() => onChange(target)}
          accessibilityRole="button"
          android_ripple={ripple.row}
          className="flex-row items-center gap-[16px] border-b border-white/10 py-[12px] ios:active:opacity-70"
        >
          <View className="flex-1 gap-[2px]">
            <Text className="text-body font-semibold text-white">{targetName(target)}</Text>
            <Text className="text-label text-white/50">
              {target.type_label}
              {target.constellation ? ` in ${constellationName(target.constellation)}` : ""}
            </Text>
          </View>
          <Text className="text-label text-white/70">{targetCatalogueLabel(target).split(" · ")[0]}</Text>
        </Pressable>
      )) : null}
    </View>
  );
}
