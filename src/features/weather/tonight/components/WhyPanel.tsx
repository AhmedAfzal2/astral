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
 * Opened, it explains what limits the night, how sure the forecast is and where the data
 * came from.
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
        className="min-h-12 flex-row items-center justify-between active:opacity-60"
      >
        <AppText variant="body" tone={open ? "primary" : "muted"} className="font-semibold">
          Why this rating?
        </AppText>
        <Icon size={22} color={withAlpha(palette.cream, 0.6)} />
      </Pressable>
      {open && <Details forecast={forecast} />}
    </View>
  );
}

function Details({ forecast }: { forecast: Forecast }) {
  const rows = factorRows(forecast);
  const sure = confidence(forecast);
  const reason = limitingText(forecast);
  const { sources, credits, summary } = forecast;
  const scope = summary.best_window ? "the best window" : "the dark hours";

  return (
    <Animated.View entering={FadeIn.duration(180)} className="pb-1">
      <AppText variant="caption" tone="faint" className="mb-1">
        What affects {scope}: 100% means no problem at all
      </AppText>
      {rows.map((r) => {
        const color = r.isMainLimit ? palette.maybe : palette.cream;
        const pct = r.value == null ? null : Math.round(r.value * 100);
        return (
          <View
            key={r.key}
            className="py-1.5"
            accessible
            accessibilityLabel={`${r.label}: ${pct == null ? "no data" : `${pct} percent, ${r.word}`}${r.isMainLimit ? ", main limit" : ""}`}
          >
            <View className="flex-row items-baseline justify-between">
              <AppText variant="caption" tone="muted">
                {r.label}
              </AppText>
              <AppText variant="caption" style={{ color: r.isMainLimit ? palette.maybe : undefined }} tone="muted">
                <AppText variant="caption" className="font-bold" style={{ color }}>
                  {pct == null ? "–" : `${pct}%`}
                </AppText>
                {"  "}
                {r.isMainLimit ? "main limit" : r.word}
              </AppText>
            </View>
            {/* Outlined track, so the empty part is as easy to see as the filled part. */}
            <View
              className="mt-1 h-2.5 overflow-hidden rounded-full"
              style={{
                backgroundColor: withAlpha(palette.cream, 0.08),
                borderWidth: 1,
                borderColor: withAlpha(palette.cream, 0.28),
              }}
            >
              <View className="h-full rounded-full" style={{ width: `${pct ?? 0}%`, backgroundColor: color }} />
            </View>
          </View>
        );
      })}

      <AppText variant="caption" tone="muted" className="mt-2 leading-6">
        {summary.headline}
        {reason ? ` ${reason}.` : ""}
      </AppText>
      <AppText variant="caption" tone="muted" className="mt-2 leading-6">
        How sure: <AppText variant="caption" className="font-bold">{sure}</AppText>
      </AppText>
      <AppText variant="caption" tone="faint" className="mt-2 leading-6">
        Sources: {sources.map((s) => `${s.name}${s.ok ? "" : " (unavailable)"}`).join(", ")}
      </AppText>
      {credits.length > 0 && (
        <AppText variant="caption" tone="faint" className="mt-1 leading-6">
          {credits.join(" · ")}
        </AppText>
      )}
    </Animated.View>
  );
}
