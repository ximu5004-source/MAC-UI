import { invoke, MacUiCommand } from "@macui/lib";
import { Alignment, MacUiWegSide, type UserAppWindow, type WidgetId } from "@macui/lib/types";
import { settingsState } from "./state/settings.svelte.ts";
import { captureDockTarget } from "./dockTarget";
import { folderOptions } from "./folderOptions";

export async function triggerPreviewWidget(itemEl: HTMLElement, windows: UserAppWindow[], hovered?: () => boolean, folder?: { id: string; path: string }) {
  const dockSide = settingsState.position;

  const elRect = itemEl.getBoundingClientRect();
  const { hitboxRect: viewRect, webviewRect } = settingsState.widgetRect;

  const toPhysical = (n: number) => Math.round(n * globalThis.devicePixelRatio);

  const anchor = {
    left: webviewRect.left + toPhysical(elRect.left),
    right: webviewRect.left + toPhysical(elRect.right),
    top: webviewRect.top + toPhysical(elRect.top),
    bottom: webviewRect.top + toPhysical(elRect.bottom),
  };
  let x: number;
  let y: number;
  let alignX: Alignment;
  let alignY: Alignment;

  switch (dockSide) {
    case MacUiWegSide.Bottom:
      x = Math.round((anchor.left + anchor.right) / 2);
      y = Math.min(viewRect.top, anchor.top - toPhysical(4));
      alignX = Alignment.Center;
      alignY = Alignment.End;
      break;
    case MacUiWegSide.Top:
      x = Math.round((anchor.left + anchor.right) / 2);
      y = Math.max(viewRect.bottom, anchor.bottom + toPhysical(4));
      alignX = Alignment.Center;
      alignY = Alignment.Start;
      break;
    case MacUiWegSide.Left:
      x = Math.max(viewRect.right, anchor.right + toPhysical(4));
      y = Math.round((anchor.top + anchor.bottom) / 2);
      alignX = Alignment.Start;
      alignY = Alignment.Center;
      break;
    case MacUiWegSide.Right:
      x = Math.min(viewRect.left, anchor.left - toPhysical(4));
      y = Math.round((anchor.top + anchor.bottom) / 2);
      alignX = Alignment.End;
      alignY = Alignment.Center;
      break;
  }

  const transitionTarget = folder ? null : await captureDockTarget(itemEl);
  if (hovered && !hovered()) return;
  await invoke(MacUiCommand.TriggerWidget, {
    payload: {
      id: "@macui/weg-preview" as WidgetId,
      desiredPosition: { x, y },
      alignX,
      alignY,
      customArgs: {
        ...(folder ? {
          folderPath: folder.path,
          folderOptions: folderOptions(folder.path),
          __macuiPopupToggleSource: "dock-folder:" + folder.id,
        } : {}),
        hwnds: windows.map((w) => w.hwnd),
        position: dockSide,
        hoverAnchor: hovered ? anchor : null,
        minimizeTarget: transitionTarget,
      },
    },
  });
}
