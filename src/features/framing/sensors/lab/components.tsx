import type { ReactNode } from "react";
import { Text, View } from "react-native";
import type { Vec3 } from "../types";
import { fixed } from "./format";

/** Red-on-black palette keeps night vision intact when testing outdoors. */

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View className="bg-neutral-950 rounded-2xl p-4 mb-4 border border-red-950">
      <Text className="text-red-500 text-lg font-bold">{title}</Text>
      {hint ? <Text className="text-red-900 text-xs mb-2">{hint}</Text> : null}
      {children}
    </View>
  );
}

export function Row({ label, value, warn = false }: { label: string; value: string; warn?: boolean }) {
  return (
    <View className="flex-row justify-between py-0.5">
      <Text className="text-red-800">{label}</Text>
      <Text className={`font-mono ${warn ? "text-yellow-500" : "text-red-400"}`}>{value}</Text>
    </View>
  );
}

export function VectorRows({ v, digits = 2 }: { v: Vec3; digits?: number }) {
  return (
    <>
      <Row label="x" value={fixed(v.x, digits)} />
      <Row label="y" value={fixed(v.y, digits)} />
      <Row label="z" value={fixed(v.z, digits)} />
    </>
  );
}
