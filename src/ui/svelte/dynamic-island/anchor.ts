import { emit, listen } from "@tauri-apps/api/event";
import type { IslandOrigin } from "./placement";

export const anchorRequest = "macui::island-anchor-request";
export interface AnchorRequest { x: number; y: number; token: string }

// Settings and shortcut triggers have a monitor point, but only the toolbar
// webview knows the live capsule bounds after user reordering and DPI changes.
export async function requestIslandOrigin(point: { x: number; y: number }) {
  const token = crypto.randomUUID();
  let receive!: (origin: IslandOrigin | null) => void;
  const response = new Promise<IslandOrigin | null>(resolve => { receive = resolve; });
  const stop = await listen<IslandOrigin>(`macui::island-anchor-${token}`, event => receive(event.payload));
  const timeout = setTimeout(() => receive(null), 250);
  try {
    await emit(anchorRequest, { ...point, token });
    return await response;
  } finally { clearTimeout(timeout); stop(); }
}
