import { Alignment, type Rect, type WidgetTriggerPayload } from "@macui/lib/types";
import { readHoverAnchor } from "../weg-preview/hoverBounds";
import { islandPlacement } from "./placement";
import { requestIslandOrigin } from "./anchor";
import { monitorFromPoint } from "@tauri-apps/api/window";

let anchor = $state<Rect | null>(null);
let fromBottom = $state(false);
let shape = $state<ReturnType<typeof islandPlacement>>(null);
let showing = 0;

class IslandPopup {
  get anchor() { return anchor; }
  get fromBottom() { return fromBottom; }
  get shape() { return shape; }
  async prepare(payload: WidgetTriggerPayload) {
    const revision = ++showing;
    const point = payload.desiredPosition;
    let next = islandPlacement(payload.customArgs?.islandOrigin);
    if (!next && point) {
      next = islandPlacement(await requestIslandOrigin(point).catch(() => null));
      if (!next) {
        const screen = await monitorFromPoint(point.x, point.y).catch(() => null);
        if (screen) {
          const { x: left, y: top } = screen.position;
          const scale = screen.scaleFactor;
          const center = Math.round(left + screen.size.width / 2);
          const half = Math.round(65 * scale);
          next = islandPlacement({
            capsule: { left: center - half, right: center + half, top, bottom: top + Math.round(26 * scale) },
            monitor: { left, top, right: left + screen.size.width, bottom: top + screen.size.height }, scale, bottom: false,
          });
        }
      }
    }
    if (revision !== showing) return;
    shape = next;
    if (next) {
      payload.desiredPosition = next.desiredPosition;
      payload.alignX = next.alignX;
      payload.alignY = next.alignY;
    }
    anchor = readHoverAnchor(payload.customArgs?.hoverAnchor);
    fromBottom = payload.alignY === Alignment.End;
  }
  keepOpen() { anchor = null; }
}

export const popup = new IslandPopup();
