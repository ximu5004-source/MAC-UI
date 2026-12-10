import assert from "node:assert/strict";
import { test } from "node:test";
import type { SysTrayIcon } from "@macui/lib/types";
import { allTrayItems, trayIconKey, trayIconLabel, trayPanelSize } from "./trayPresentation.ts";

import { toolbarPinKey, isOnToolbar } from "libs/ui/svelte/utils/trayPresentation";

function icon(uid: number, overrides: Partial<SysTrayIcon> = {}): SysTrayIcon {
  return {
    stable_id: { HandleUid: [100, uid] },
    uid,
    window_handle: 100,
    guid: null,
    executable: null,
    tooltip: `App ${uid}`,
    icon_path: null,
    icon_handle: null,
    icon_image_hash: null,
    notification: null,
    notification_revision: 0,
    callback_message: 1024,
    version: 4,
    is_visible: true,
    ...overrides,
  };
}

test("full tray includes non-messaging, hidden, and native system icons", () => {
  const source = [
    icon(1),
    icon(2, { is_visible: false }),
    icon(3, { guid: "7820ae73-23e3-4229-82c1-e41cb67d5b9c" }),
    icon(4, { executable: "C:\\Apps\\Weixin.exe", is_visible: false }),
  ];
  const result = allTrayItems(source);
  assert.equal(result.length, 4);
  assert.equal(result[0]?.uid, 4);
  assert.deepEqual(new Set(result.map(trayIconKey)), new Set(source.map(trayIconKey)));
  assert.deepEqual(source.map((item) => item.uid), [1, 2, 3, 4]);
});

test("only duplicate stable IDs are merged, not different icons from the same app", () => {
  const result = allTrayItems([
    icon(1, { tooltip: "App" }),
    icon(2, { tooltip: "App" }),
    icon(1, { tooltip: "App updated", is_visible: false }),
  ]);
  assert.equal(result.length, 2);
  assert.equal(result.find((item) => item.uid === 1)?.tooltip, "App updated");
  assert.equal(result.find((item) => item.uid === 1)?.is_visible, false);
});

test("unnamed icons keep a useful executable fallback and are not dropped", () => {
  assert.equal(trayIconLabel(icon(1, { tooltip: " ", executable: "C:\\Apps\\PixPin.exe" })), "PixPin");
  assert.equal(trayIconLabel(icon(2, { tooltip: "", executable: null })), "");
  assert.equal(allTrayItems([icon(2, { tooltip: "", executable: null })]).length, 1);
});

test("tray dimensions use monitor work area with DPI scaling, not popup viewport", () => {
  assert.deepEqual(trayPanelSize(3840, 2100), { width: 360, maxHeight: 600 });
  assert.deepEqual(trayPanelSize(1920, 1080, 2), { width: 360, maxHeight: 476 });
  assert.deepEqual(trayPanelSize(320, 480), { width: 288, maxHeight: 416 });
  assert.deepEqual(trayPanelSize(NaN, NaN, 0), { width: 360, maxHeight: 600 });
});

test("Task Manager renders one tile per callback window and forwards the visible meter ID", () => {
  const meter = (id: number, visible: boolean, hwnd = 12) => icon(id, {
    executable: "C:\\Windows\\System32\\Taskmgr.exe", window_handle: hwnd, is_visible: visible,
  });
  const hidden = Array.from({ length: 12 }, (_, i) => meter(i, false));
  assert.deepEqual(allTrayItems([...hidden, meter(15, true)]).map(x => x.uid), [15]);
  assert.equal(allTrayItems([meter(2, false), meter(3, true, 14)]).length, 2);
});

test("pin identity survives new handles, changed tooltips, and rotating Task Manager meters", () => {
  const first = icon(1, { executable: "C:/Apps/Example.exe" });
  const restart = { ...first, executable: "c:/apps/example.exe", stable_id: { HandleUid: [200, 1] as [number, number] }, tooltip: "" };
  const key = toolbarPinKey(first)!;
  assert.equal(toolbarPinKey(restart), key);
  assert.equal(isOnToolbar(restart, { [key]: true }), true);
  assert.notEqual(toolbarPinKey({ ...first, uid: 2 }), key);
  const meter = { ...first, executable: "C:/Windows/System32/Taskmgr.exe" };
  assert.equal(toolbarPinKey(meter), toolbarPinKey({ ...meter, uid: 12 }));
  assert.equal(toolbarPinKey(icon(1)), null);
  assert.equal(toolbarPinKey(icon(1, { stable_id: { Guid: "ABC" } })), "guid:abc");
});

test("automatic icons can be removed and explicit pins have no eight-item cutoff", () => {
  const wecom = icon(1, { executable: "WXWork.exe" });
  assert.equal(isOnToolbar(wecom, {}), true);
  assert.equal(isOnToolbar(wecom, { [toolbarPinKey(wecom)!]: false }), false);
  const icons = Array.from({ length: 12 }, (_, i) => icon(i, { executable: "Tool.exe" }));
  const pins = Object.fromEntries(icons.map(item => [toolbarPinKey(item)!, true]));
  assert.equal(allTrayItems(icons).filter(item => isOnToolbar(item, pins)).length, 12);
});
