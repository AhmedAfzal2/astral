/**
 * The user's chosen target, shared by every module (weather, framing, polar alignment,
 * star map). Depends on no feature module, so any module can import it:
 *
 *   import { useSelectedTarget, targetPosition } from "@/shared/selected-target";
 *   const target = useSelectedTarget((s) => s.target);
 *   const pos = target && targetPosition(target, new Date());   // J2000 RA/Dec, degrees
 */
export { targetPosition } from "./position";
export { useSelectedTarget } from "./selectedTarget";
export type { SelectedTarget } from "./types";
