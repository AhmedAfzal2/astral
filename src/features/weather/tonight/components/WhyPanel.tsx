import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";

import { palette, withAlpha } from "@/shared/theme";
import { AppText } from "@/shared/ui";

import type { Forecast } from "../../api/types";
import { confidence, factorRows, limitingText } from "../forecastView";

/**
 * "Why this rating?": closed by default so the screen stays calm.
 * Opened, it explains what limits the night, how sure the forecast is, which model made it,
 * and where the data came from.
 */
export function WhyPanel({ forecast }: { forecast: Forecast }) {
  const [open, setOpen] = useState(false);
  const Icon = open ? ChevronUp : ChevronDown;

  return (
    <View className="mt-3 border-t pt-1" style={{ borderTopColor: withAlpha(palette.cream, 0.1) }}>
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="min-h-11 flex-row items-center justify-between active:opacity-60"
      >
        <AppText variant="body" tone={open ? "primary" : "muted"} className={open ? "font-semibold" : ""}>
          Why this rating?
        </AppText>
        <Icon size={18} color={withAlpha(palette.cream, 0.6)} />
      </Pressable>
      {open && <Details forecast={forecast} />}
    </View>
  );
}

function Details({ forecast }: { forecast: Forecast }) {
  const rows = factorRows(forecast);
  const sure = confidence(forecast);
  const reason = limitingText(forecast);
  const { model, sources, credits, summary } = forecast;
  const scope = summary.best_window ? "the best window" : "the dark hours";

  return (
    <Animated.View entering={FadeIn.duration(180)} className="pb-1">
      <AppText variant="caption" tone="faint" className="mb-1">
        What affects {scope} (longer bar = better)
      </AppText>
      {rows.map((r) => {
        const color = r.isMainLimit ? palette.maybe : palette.cream;
        return (
          <View key={r.key} className="flex-row items-center gap-3 py-1">
            <AppText variant="caption" tone="muted" className="w-24">
              {r.label}
            </AppText>
            <View className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ backgroundColor: withAlpha(palette.cream, 0.1) }}>
              <View className="h-full rounded-full" style={{ width: `${Math.round((r.value ?? 0) * 100)}%`, backgroundColor: color }} />
            </View>
            <AppText variant="caption" className="w-20 text-right" style={{ color: r.isMainLimit ? palette.maybe : undefined }} tone="muted">
              {r.isMainLimit ? "main limit" : r.word}
            </AppText>
          </View>
        );
      })}

      <AppText variant="caption" tone="muted" className="mt-2 leading-5">
        {summary.headline}
        {reason ? ` ${reason}.` : ""}
      </AppText>
      <AppText variant="caption" tone="muted" className="mt-2 leading-5">
        How sure: <AppText variant="caption" className="font-bold">{sure.word}</AppText>
        {sure.spread != null ? `, the weather models differ by ${Math.round(sure.spread)}%.` : "."}
      </AppText>
      <AppText variant="caption" tone="muted" className="mt-1 leading-5">
        {model.method === "model" ? `Cloud model ${model.version ?? ""}`.trim() : "Rules (cloud model not loaded)"}: {model.note}
      </AppText>
      <AppText variant="caption" tone="faint" className="mt-2 leading-5">
        Sources: {sources.map((s) => `${s.name}${s.ok ? "" : " (unavailable)"}`).join(", ")}
      </AppText>
      {credits.length > 0 && (
        <AppText variant="caption" tone="faint" className="mt-1 leading-5">
          {credits.join(" · ")}
        </AppText>
      )}
    </Animated.View>
  );
}
