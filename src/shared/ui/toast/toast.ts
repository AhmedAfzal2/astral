import { type ToastKind, useToastStore } from "./toastStore";

const DEFAULT_MS: Record<ToastKind, number | null> = {
  loading: null, // stays until you update or dismiss it
  success: 2200,
  info: 3000,
  error: 4500,
};

const timers = new Map<string, ReturnType<typeof setTimeout>>();
let counter = 0;

type Options = {
  /** Reuse an id to replace a toast in place (e.g. loading → success). */
  id?: string;
  durationMs?: number | null;
};

function show(kind: ToastKind, message: string, options: Options = {}): string {
  const id = options.id ?? `toast-${++counter}`;
  const durationMs = options.durationMs === undefined ? DEFAULT_MS[kind] : options.durationMs;
  clearTimeout(timers.get(id));
  timers.delete(id);
  useToastStore.getState().upsert({ id, kind, message, durationMs });
  if (durationMs != null) timers.set(id, setTimeout(() => dismiss(id), durationMs));
  return id;
}

function dismiss(id: string): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
  useToastStore.getState().remove(id);
}

/**
 * App-wide notifications, callable from anywhere (components, hooks, plain functions):
 *
 *   toast.success("Saved");
 *   const id = toast.loading("Uploading…"); ... toast.success("Uploaded", { id });
 *   await toast.promise(refresh(), { loading: "Updating…", success: "Updated", error: (e) => e.message });
 *
 * Shown by <Toaster /> (mounted once in the root layout).
 */
export const toast = {
  loading: (message: string, options?: Options) => show("loading", message, options),
  success: (message: string, options?: Options) => show("success", message, options),
  error: (message: string, options?: Options) => show("error", message, options),
  info: (message: string, options?: Options) => show("info", message, options),
  dismiss,
  /** Loading toast while `work` runs, then success or error in the same spot. Returns `work`'s result. */
  async promise<T>(
    work: Promise<T>,
    messages: { loading: string; success: string | ((value: T) => string); error: string | ((e: Error) => string) },
    options: Options = {},
  ): Promise<T> {
    const id = show("loading", messages.loading, { ...options, durationMs: null });
    try {
      const value = await work;
      show("success", typeof messages.success === "function" ? messages.success(value) : messages.success, { id });
      return value;
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      show("error", typeof messages.error === "function" ? messages.error(err) : messages.error, { id });
      throw err;
    }
  },
};
