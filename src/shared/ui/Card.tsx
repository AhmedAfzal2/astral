import { View, type ViewProps } from "react-native";

/** Rounded dark panel that groups one piece of information. */
export function Card({ className, ...rest }: ViewProps) {
  return <View className={`rounded-3xl bg-ink p-4 ${className ?? ""}`} {...rest} />;
}
