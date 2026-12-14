import { Text, View } from "react-native";

export type Fact = { label: string; value: string | null };

/** Labelled facts in two columns, with a line between rows. Facts without a value are left out. */
export function FactGrid({ facts }: { facts: Fact[] }) {
  const shown = facts.filter((fact) => fact.value);
  const rows = Array.from({ length: Math.ceil(shown.length / 2) }, (_, row) => shown.slice(row * 2, row * 2 + 2));
  return (
    <View>
      {rows.map((row, index) => (
        <View key={row[0].label} className={`flex-row gap-[16px] py-[10px] ${index > 0 ? "border-t border-white/10" : ""}`}>
          {row.map((fact) => (
            <View key={fact.label} className="flex-1 gap-[2px]">
              <Text className="text-caption text-white/50">{fact.label}</Text>
              <Text className="text-label text-white">{fact.value}</Text>
            </View>
          ))}
          {row.length === 1 ? <View className="flex-1" /> : null}
        </View>
      ))}
    </View>
  );
}
