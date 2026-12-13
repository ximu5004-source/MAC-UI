import { MacUiEvent, subscribe, Widget } from "@macui/lib";
import { type FocusedApp, MacUiWegSide, PowerMode, type UserAppWindow, type UserAppWindowColors } from "@macui/lib/types";
import { gameCoversMonitor } from "../dockVisibility";
import { systemState } from "./system.svelte.ts";
import { settingsState } from "./settings.svelte.ts";
import { debounce } from "lodash";
import type { AppOrFileWegItem } from "../types.ts";
import { focused, interactables, powerMode, previews, selfWinId, windowsColors } from "./getters.svelte.ts";

export { focused, interactables, previews, windowsColors };

const widget = Widget.getCurrent();

let _delayedFocused = $state<FocusedApp | null>(null);
const setDelayedFocused = debounce((v: FocusedApp) => {
  _delayedFocused = v;
}, 200);

subscribe(MacUiEvent.GlobalFocusChanged, (e) => {
  focused.value = e.payload;
  setDelayedFocused(e.payload);
  if (e.payload.hwnd !== selfWinId.value) {
    setDelayedFocused.flush();
  }
});

const foregroundWindow = $derived(interactables.value.find(w => w.hwnd === focused.value.hwnd));
const _foregroundFullscreen = $derived(!!foregroundWindow && foregroundWindow.monitor === widget.decoded.monitorId &&
  !foregroundWindow.isIconic && foregroundWindow.isFullscreen);
const _gameActive = $derived(gameCoversMonitor(
  focused.value, foregroundWindow, systemState.currentMonitor, powerMode.value === PowerMode.GameMode,
));

const _currentMonitorMaximizedColors = $derived.by((): UserAppWindowColors | null => {
  const monitorId = widget.decoded.monitorId;
  const maximized = interactables.value
    .toSorted((a, b) => b.lastForegroundAt - a.lastForegroundAt)
    .find((w) => !w.isIconic && w.isZoomed && w.monitor === monitorId);
  if (!maximized) return null;
  return windowsColors.value[maximized.hwnd] ?? null;
});

const _isDockOverlapped = $derived.by(() => {
  // If foreground is not in interactable windows, return false directly, this handled start menu or desktop focus cases.
  if (!foregroundWindow) {
    return false;
  }

  // Check if any interactable window overlaps with the hitbox
  const a = settingsState.widgetRect.hitboxRect;
  for (const app of interactables.value) {
    if (app.monitor !== widget.decoded.monitorId || app.isIconic || !app.rect) continue;
    const b = app.rect;

    if (!(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom)) {
      return true;
    }
  }

  return false;
});

class WindowsState {
  get gameActive() {
    return _gameActive;
  }

  get foregroundFullscreen() {
    return _foregroundFullscreen;
  }

  get delayedFocused(): FocusedApp | null {
    return _delayedFocused;
  }

  get isDockOverlapped() {
    return _isDockOverlapped;
  }
}

export const windowsState = new WindowsState();

// on change of this function update src\background\widgets\weg\cli.rs too.
export function getWindowsForItem(
  item: AppOrFileWegItem,
  windows: UserAppWindow[],
): UserAppWindow[] {
  const itemCommand = item.relaunch?.command.toLowerCase();
  const itemPath = item.path.toLowerCase();

  return windows.filter((w) => {
    if (w.umid) {
      return item.umid === w.umid;
    }
    const winPath = w.process.path?.toLowerCase() ?? "";
    return winPath !== "" && (itemCommand === winPath || itemPath === winPath);
  });
}

$effect.root(() => {
  $effect(() => {
    const colors = _currentMonitorMaximizedColors;
    const root = document.documentElement;

    root.dataset.thereIsMaximizedOnBg = `${!!colors}`;

    if (!colors) {
      root.style.removeProperty("--window-gradient");
      return;
    }

    const toRgba = ({ r, g, b, a }: { r: number; g: number; b: number; a: number }) =>
      `rgba(${r},${g},${b},${(a / 255).toFixed(3)})`;

    const toHGradient = (stops: typeof colors.top) =>
      `linear-gradient(to right,${
        stops
          .map((c, i) => `${toRgba(c)} ${((i / (stops.length - 1)) * 100).toFixed(1)}%`)
          .join(",")
      })`;

    const toVGradient = (stops: typeof colors.left) =>
      `linear-gradient(to bottom,${
        stops
          .map((c, i) => `${toRgba(c)} ${((i / (stops.length - 1)) * 100).toFixed(1)}%`)
          .join(",")
      })`;

    const pos = settingsState.position;
    if (pos === MacUiWegSide.Top) {
      root.style.setProperty("--window-gradient", toHGradient(colors.top));
    } else if (pos === MacUiWegSide.Bottom) {
      root.style.setProperty("--window-gradient", toHGradient(colors.bottom));
    } else if (pos === MacUiWegSide.Left) {
      root.style.setProperty("--window-gradient", toVGradient(colors.left));
    } else {
      root.style.setProperty("--window-gradient", toVGradient(colors.right));
    }
  });
});
