import { MacUiEvent } from "@macui/lib";
import { window as TauriWindow } from "@macui/lib/tauri";

export interface LayeredHitboxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LayeredHitboxOptions {
  getPhysicalRect: () => LayeredHitboxRect;
  shouldAllowMouseEvent?: (element: Element) => boolean;
  onPointerOverChange?: (over: boolean) => void;
  movingElement?: HTMLElement | null;
}

export async function declareDocumentAsLayeredHitbox(
  options: LayeredHitboxOptions,
): Promise<() => void> {
  const { getPhysicalRect, shouldAllowMouseEvent = (element) => element != document.body } = options;
  const window = TauriWindow.getCurrentWindow();

  await window.setIgnoreCursorEvents(true);
  let interactive = false;
  let cursor: [number, number] | undefined;
  function setInteractive(over: boolean) {
    if (over === interactive) return;
    interactive = over;
    options.onPointerOverChange?.(over);
    void window.setIgnoreCursorEvents(!over).catch(console.error);
  }

  function updateHitbox() {
    if (!cursor) return;
    const [x, y] = cursor;
    const rect = getPhysicalRect();
    const inside = x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
    const element = inside ? document.elementFromPoint(
      (x - rect.x) / globalThis.devicePixelRatio, (y - rect.y) / globalThis.devicePixelRatio,
    ) : null;
    setInteractive(!!element && shouldAllowMouseEvent(element));
  }
  const unlistenMouseMove = await window.listen<[number, number]>(MacUiEvent.GlobalMouseMove, event => {
    cursor = event.payload;
    updateHitbox();
  });
  // A sliding Dock can reach the pointer after the last global mouse event.
  const onTransitionEnd = (event: TransitionEvent) => {
    if (event.target === options.movingElement && event.propertyName === "transform") updateHitbox();
  };
  options.movingElement?.addEventListener("transitionend", onTransitionEnd);
  const onTouchStart = (event: TouchEvent) => setInteractive(shouldAllowMouseEvent(event.target as Element));
  globalThis.addEventListener("touchstart", onTouchStart);

  return () => {
    unlistenMouseMove();
    options.movingElement?.removeEventListener("transitionend", onTransitionEnd);
    options.onPointerOverChange?.(false);
    globalThis.removeEventListener("touchstart", onTouchStart);
    window.setIgnoreCursorEvents(false);
  };
}
