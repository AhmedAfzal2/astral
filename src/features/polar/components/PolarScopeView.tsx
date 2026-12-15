import type { ComponentType } from "react";
import type { ReticleStyle } from "../mounts";
import { ClockReticle } from "./reticles/ClockReticle";
import type { ReticleProps } from "./reticles/common";
import { IOptronReticle } from "./reticles/IOptronReticle";
import { SkyWatcherReticle } from "./reticles/SkyWatcherReticle";

const RETICLES: Record<ReticleStyle, ComponentType<ReticleProps>> = {
  "sky-watcher": SkyWatcherReticle,
  ioptron: IOptronReticle,
  clock: ClockReticle,
};

export function PolarScopeView({ reticle, ...props }: ReticleProps & { reticle: ReticleStyle }) {
  const Reticle = RETICLES[reticle];
  return <Reticle {...props} />;
}
