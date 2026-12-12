import { SvelteMap } from "svelte/reactivity";
import type { AppOrFileWegItem } from "../types.ts";
import { getWindowsForItem, interactables } from "./windows.svelte.ts";

class LaunchMotion {
  private pending = new SvelteMap<string, { previous: Set<number>; cancel: () => void; land: () => void }>();

  has(id: string) {
    return this.pending.has(id);
  }

  start(item: AppOrFileWegItem) {
    const id = item.id;
    this.pending.get(id)?.cancel();
    const previous = new Set(getWindowsForItem(item, interactables.value).map(win => win.hwnd));
    const started = performance.now();
    let landing = false;
    const cancel = () => {
      clearTimeout(timer);
      if (this.pending.get(id)?.cancel === cancel) this.pending.delete(id);
    };
    // Tray-only applications and failed shell launches may never create a window.
    let timer = setTimeout(cancel, 6560);
    const land = () => {
      if (landing) return;
      landing = true;
      // Finish the current hop so fast launches don't snap back from midair.
      const elapsed = (performance.now() - started) % 820;
      clearTimeout(timer);
      timer = setTimeout(cancel, Math.max(0, 660 - elapsed));
    };
    this.pending.set(id, { previous, cancel, land });
    return cancel;
  }

  observe(id: string, windows: readonly { hwnd: number }[]) {
    const launch = this.pending.get(id);
    if (launch && windows.some(win => !launch.previous.has(win.hwnd))) launch.land();
  }
}

export const launchMotion = new LaunchMotion();
