/**
 * Toasts: short notifications at the top of the screen (loading, success, error, info).
 *   import { toast } from "@/shared/ui/toast";   toast.success("Saved");
 * <Toaster /> is mounted once in src/app/_layout.tsx.
 */
export { toast } from "./toast";
export { Toaster } from "./Toaster";
export type { Toast, ToastKind } from "./toastStore";
