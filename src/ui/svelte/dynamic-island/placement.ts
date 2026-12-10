import { Alignment, type Rect } from "@macui/lib/types";
import { readHoverAnchor } from "../weg-preview/hoverBounds";

export interface IslandOrigin {
  capsule: Rect;
  monitor: Rect;
  scale: number;
  bottom: boolean;
}

export function islandPlacement(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { capsule, monitor, scale, bottom } = value as IslandOrigin;
  if (!readHoverAnchor(capsule) || !readHoverAnchor(monitor) || !Number.isFinite(scale) || scale <= 0) return null;
  const physicalWidth = Math.min(Math.round(520 * scale), monitor.right - monitor.left);
  const left = Math.max(monitor.left, Math.min(monitor.right - physicalWidth,
    Math.round((capsule.left + capsule.right - physicalWidth) / 2)));
  return {
    desiredPosition: { x: left, y: bottom ? capsule.bottom : capsule.top },
    alignX: Alignment.Start,
    alignY: bottom ? Alignment.End : Alignment.Start,
    width: physicalWidth / scale,
    maxHeight: (bottom ? capsule.bottom - monitor.top : monitor.bottom - capsule.top) / scale,
    inset: (capsule.left - left) / scale,
    capsuleWidth: (capsule.right - capsule.left) / scale,
    capsuleHeight: (capsule.bottom - capsule.top) / scale,
  };
}
