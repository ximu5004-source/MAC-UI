import { invoke, MacUiCommand } from "@macui/lib";
import { HideMode, ZOrder } from "@macui/lib/types";
import { atDockEdge, shouldHideDock } from "../dockVisibility";
import { mousePos, virtualDesktops } from "./getters.svelte.ts";
import { settingsState } from "./settings.svelte.ts";
import { systemState } from "./system.svelte.ts";
import { windowsState } from "./windows.svelte.ts";
import { isThisWebviewFocused, isTouchPrimary } from "libs/ui/svelte/utils";

const isSwitchingWorkspace = $derived(virtualDesktops.value.switching);

let _hiddenByAutohide = $state(false);
let _isDraggingItem = $state(false);

export const dockShouldBeHidden = {
  get value() {
    return _hiddenByAutohide;
  },
};

export function setDockIsDraggingItem(isDragging: boolean): void {
  _isDraggingItem = isDragging;
}

export const dockIsDragging = {
  get value() {
    return _isDraggingItem;
  },
};

const atEdge = $derived(atDockEdge(systemState.currentMonitor.rect, settingsState.position, mousePos.value));
const shouldHide = $derived(shouldHideDock(
  settingsState.hideMode, windowsState.isDockOverlapped, windowsState.foregroundFullscreen,
  atEdge || settingsState.pointerOverDock || isTouchPrimary.value || isThisWebviewFocused.value || _isDraggingItem,
));

$effect.root(() => {
  $effect(() => {
    // Reassert the native stacking order once on edge entry, without taking keyboard focus.
    if (settingsState.isReady && !windowsState.gameActive && atEdge) {
      void invoke(MacUiCommand.SetSelfZOrder, { zOrder: ZOrder.TopMost }).catch(console.error);
    }
  });
  $effect(() => {
    if (windowsState.gameActive) {
      _hiddenByAutohide = true;
      return;
    }
    if (isSwitchingWorkspace) return;
    const hidden = shouldHide;
    const immediate = _isDraggingItem || isTouchPrimary.value ||
      (settingsState.hideMode === HideMode.Never && !windowsState.foregroundFullscreen);
    if (immediate) {
      _hiddenByAutohide = hidden;
      return;
    }
    const timer = setTimeout(() => { _hiddenByAutohide = hidden; },
      hidden ? settingsState.delayToHide : settingsState.delayToShow);
    return () => clearTimeout(timer);
  });
});
