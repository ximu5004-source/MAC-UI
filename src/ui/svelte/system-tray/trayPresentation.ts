export { allTrayItems, trayIconKey, trayIconLabel, trayTileKey } from "libs/ui/svelte/utils/trayPresentation";

/** Limits are based on the monitor, never on the auto-sized popup's own viewport. */
export function trayPanelSize(workWidth: number, workHeight: number, scaleFactor = 1) {
  const scale = Number.isFinite(scaleFactor) && scaleFactor > 0 ? scaleFactor : 1;
  const width = Number.isFinite(workWidth) && workWidth > 0 ? workWidth / scale : 1920;
  const height = Number.isFinite(workHeight) && workHeight > 0 ? workHeight / scale : 1080;
  return {
    width: Math.max(1, Math.min(360, Math.floor(width - 32))),
    maxHeight: Math.max(1, Math.min(600, Math.floor(height - 64))),
  };
}
