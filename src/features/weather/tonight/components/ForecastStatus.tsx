import { AppText } from "@/shared/ui";

import { ago } from "../format";

type Props = {
  updatedAt: number;
  refreshing: boolean;
  error: Error | null;
  now: number;
};

/** One quiet line: how old the forecast is, or that it's an offline copy. Refresh is in the header. */
export function ForecastStatus({ updatedAt, refreshing, error, now }: Props) {
  let text = "";
  if (refreshing) text = "Updating…";
  else if (error && updatedAt)
    text = `Offline copy from ${ago(updatedAt, now)} · ${error.message}`;
  else if (error) text = error.message;
  else if (updatedAt) text = `Updated ${ago(updatedAt, now)}`;
  if (!text) return null;
  return (
    <AppText
      variant="caption"
      tone="faint"
      className="px-1 text-center"
      numberOfLines={2}
    >
      {text}
    </AppText>
  );
}
