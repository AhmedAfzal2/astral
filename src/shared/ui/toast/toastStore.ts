import { create } from "zustand";

export type ToastKind = "loading" | "success" | "error" | "info";

export type Toast = {
  id: string;
  kind: ToastKind;
  message: string;
  /** Auto-hide after this many ms; loading toasts stay until updated or dismissed. */
  durationMs: number | null;
};

type ToastState = {
  toasts: Toast[];
  upsert: (t: Toast) => void;
  remove: (id: string) => void;
};

/** At most this many on screen; older ones make room. */
const MAX_VISIBLE = 3;

export const useToastStore = create<ToastState>()((set) => ({
  toasts: [],
  upsert: (t) =>
    set((s) => {
      const exists = s.toasts.some((x) => x.id === t.id);
      const toasts = exists ? s.toasts.map((x) => (x.id === t.id ? t : x)) : [...s.toasts, t];
      return { toasts: toasts.slice(-MAX_VISIBLE) };
    }),
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}));
