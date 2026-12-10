import type { SysTrayIcon } from "@macui/lib/types";
import { communicationApp } from "./communication";

export function trayIconKey(item: SysTrayIcon): string {
  return JSON.stringify(item.stable_id);
}

export function trayIconLabel(item: SysTrayIcon): string {
  return item.tooltip.trim() || item.executable?.split(/[\\/]/).pop()?.replace(/\.exe$/i, "") || "";
}

// Task Manager rotates several registered CPU meter icons on one callback
// window. Keep its current native ID for clicks but one tile for that window.
export function trayTileKey(item: SysTrayIcon): string {
  return item.window_handle && /[\\/]system32[\\/]taskmgr\.exe$/i.test(item.executable ?? "")
    ? "task-manager:" + item.window_handle : trayIconKey(item);
}

/** This is the full tray, not the toolbar's messaging shortlist or Windows' pinned subset. */
export function allTrayItems(items: readonly SysTrayIcon[]): SysTrayIcon[] {
  const unique = new Map(items.map((item) => [trayIconKey(item), item]));
  const isMessaging = (item: SysTrayIcon) => !!communicationApp(`${item.executable ?? ""} ${item.tooltip}`);
  const tiles = new Map<string, SysTrayIcon>();
  for (const item of unique.values()) {
    const key = trayTileKey(item);
    const previous = tiles.get(key);
    if (!previous || Number(item.is_visible) > Number(previous.is_visible) ||
      (item.is_visible === previous.is_visible && (item.uid ?? Infinity) < (previous.uid ?? Infinity))) {
      tiles.set(key, item);
    }
  }
  return [...tiles.values()].sort((a, b) =>
    Number(isMessaging(b)) - Number(isMessaging(a)) ||
    (a.executable || trayIconLabel(a)).localeCompare(b.executable || trayIconLabel(b), undefined, { numeric: true }) ||
    trayIconKey(a).localeCompare(trayIconKey(b))
  );
}

export type ToolbarPins = Record<string, boolean>;

export function toolbarPinKey(item: SysTrayIcon): string | null {
  const exe = item.executable?.replaceAll("/", "\\").toLowerCase();
  if (exe?.endsWith("\\system32\\taskmgr.exe")) return "app:" + exe;
  const guid = item.guid ?? ("Guid" in item.stable_id ? item.stable_id.Guid : null);
  if (guid) return "guid:" + guid.toLowerCase();
  const uid = item.uid ?? ("HandleUid" in item.stable_id ? item.stable_id.HandleUid[1] : null);
  return exe && uid != null ? JSON.stringify([exe, uid]) : null;
}

export function isOnToolbar(item: SysTrayIcon, pins: ToolbarPins): boolean {
  const key = toolbarPinKey(item);
  if (key && typeof pins[key] === "boolean") return pins[key];
  return !!communicationApp(`${item.executable ?? ""} ${item.tooltip}`);
}
