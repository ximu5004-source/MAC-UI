import type { FocusedApp, UserAppWindow } from "@macui/lib/types";

type Side = "Top" | "Bottom" | "Left" | "Right";
type Rect = { left: number; right: number; top: number; bottom: number };
type DockMonitor = { id: string; rect: Rect; scaleFactor: number };

type Foreground = Pick<FocusedApp, "hwnd" | "monitor" | "class" | "exe" | "isFullscreened" | "rect">;
type WindowInfo = Pick<UserAppWindow, "monitor" | "isIconic" | "isFullscreen" | "rect"> & {
  process: { path: string | null };
};

export function gameCoversMonitor(
  focus: Foreground, tracked: WindowInfo | undefined, monitor: DockMonitor, gameMode: boolean,
): boolean {
  if (!focus.hwnd || tracked?.isIconic || (tracked?.monitor ?? focus.monitor) !== monitor.id) return false;
  if (/^(Progman|WorkerW|Shell_TrayWnd|Shell_SecondaryTrayWnd)$/i.test(focus.class)) return false;

  // DWM excludes the invisible resize frame on the sides and bottom of a borderless window.
  const bounds = tracked?.rect ?? focus.rect;
  const screen = monitor.rect;
  const frame = Math.ceil(8 * monitor.scaleFactor);
  const covers = bounds && bounds.left <= screen.left + frame && bounds.top <= screen.top + 2 * monitor.scaleFactor &&
    bounds.right >= screen.right - frame && bounds.bottom >= screen.bottom - frame;
  if (!covers && !(tracked?.isFullscreen ?? focus.isFullscreened)) return false;

  const path = tracked?.process.path ?? focus.exe ?? "";
  return gameMode || /^(UnityWndClass|UnrealWindow|Godot(?:_Engine)?|Valve001)$/i.test(focus.class) ||
    /[\\/](?:steamapps[\\/]common|XboxGames|Epic Games)[\\/]/i.test(path);
}

export function atDockEdge(rect: Rect, side: Side, point: { x: number; y: number }): boolean {
  const { x, y } = point;
  if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return false;
  switch (side) {
    case "Top": return y - rect.top <= 2;
    case "Bottom": return rect.bottom - 1 - y <= 2;
    case "Left": return x - rect.left <= 2;
    case "Right": return rect.right - 1 - x <= 2;
  }
}

export function shouldHideDock(
  mode: "Never" | "Always" | "OnOverlap", overlapped: boolean, fullscreen: boolean, interacting: boolean,
): boolean {
  return !interacting && (fullscreen || mode === "Always" || (mode === "OnOverlap" && overlapped));
}
