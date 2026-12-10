import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MACUI_PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve("dist");
const mock = await fs.readFile("scripts/qa/mac-panels-mock.js", "utf8");

function configureDock() {
  const widget = window.__MACUI_WIDGET_INSTANCE;
  const monitor = "fixture-monitor";
  const commands = window.dockCommands = [];
  widget.decoded = { monitorId: monitor };
  widget.windowId = 32;
  widget.attachPosition = () => {};
  widget.ready = async ({ show }) => commands.push(show ? "show" : "hide");
  widget.hide = async () => commands.push("hide");
  widget.window.onDragDropEvent = async () => () => {};
  const original = window.__TAURI_INTERNALS__.invoke;
  window.__TAURI_INTERNALS__.invoke = async (command, args) => {
    commands.push(command);
    switch (command) {
      case "get_connected_monitors": return [{ id: monitor, isPrimary: true, scaleFactor: 1,
        rect: { left: 0, top: 0, right: 1100, bottom: 1400 } }];
      case "get_mouse_position": return [350, 150];
      case "get_virtual_desktops": return { switching: false, desktops: [] };
      case "get_self_window_id": return 32;
      case "get_focused_app": return { hwnd: 71, ownerHwnd: 0 };
      case "get_user_app_windows": case "state_get_plugins": return [];
      case "get_user_app_windows_colors": case "get_user_app_windows_previews": return {};
      case "state_get_weg_items": return { left: [], center: [], right: [], isReorderDisabled: false };
      case "state_get_settings": {
        const settings = await original(command, args);
        settings.dateFormat = "HH:mm";
        settings.byWidget["@macui/weg"] = {
          size: 48, position: "Bottom", margin: 4, padding: 4, spaceBetweenItems: 4,
          hideMode: "OnOverlap", delayToHide: 5, delayToShow: 5,
        };
        return settings;
      }
      default: return original(command, args);
    }
  };
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  const errors = [];
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
  await page.route("http://dock.localhost/**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("index.html")) return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<html><head><link rel="stylesheet" href="./index.css"></head><body><div hidden id="fixture-status"></div><div id="root"></div><script>${mock};(${configureDock.toString()})();</script><script type="module" src="./index.js"></script></body></html>`,
    });
    const file = path.resolve(root, "." + pathname);
    if (!file.startsWith(root + path.sep)) return route.abort();
    try {
      return await route.fulfill({ path: file });
    } catch {
      return route.fulfill({ status: 404, body: "" });
    }
  });
  await page.goto("http://dock.localhost/svelte/weg/index.html");
  const bar = page.locator(".taskbar");
  await bar.waitFor({ timeout: 5000 });
  await page.mouse.move(10, 10);
  const windowChanged = fullscreen => page.evaluate(fullscreen => {
    window.emitFixtureEvent("user::windows-changed", [{
      hwnd: 71, process: { path: null }, monitor: "fixture-monitor", isIconic: false, isFullscreen: fullscreen,
      rect: { left: 0, top: 0, right: 1100, bottom: 1400 },
    }]);
    window.emitFixtureEvent("global-focus-changed", { hwnd: 71, ownerHwnd: 0, exe: "browser.exe" });
  }, fullscreen);
  for (const fullscreen of [false, true]) {
    await windowChanged(fullscreen);
    await page.waitForSelector(".taskbar.hidden", { state: "attached" });
    await page.evaluate(() => window.emitFixtureEvent("global-mouse-move", [520, 1399]));
    await page.waitForSelector(".taskbar:not(.hidden)", { state: "attached" });
    // The native overlay occupies the bottom half of the monitor, y = 700..1399.
    await page.locator("#root").evaluate(async root => {
      await Promise.all(root.getAnimations().map(animation => animation.finished.catch(() => {})));
      const rect = root.getBoundingClientRect();
      window.emitFixtureEvent("global-mouse-move", [rect.x + rect.width / 2, 700 + rect.y + rect.height / 2]);
    });
    // Wait beyond delayToHide, then verify pointer input keeps the revealed Dock usable.
    await page.waitForTimeout(40);
    assert.ok(!(await bar.getAttribute("class")).split(/\s+/).includes("hidden"));
    await page.evaluate(() => window.emitFixtureEvent("global-mouse-move", [300, 200]));
    await page.waitForSelector(".taskbar.hidden", { state: "attached" });
  }
  const calls = await page.evaluate(() => window.dockCommands);
  assert.ok(calls.includes("show"));
  assert.equal(calls.filter(c => c === "set_self_z_order").length, 2);
  assert.ok(!calls.includes("hide") && !calls.includes("request_focus"));
  assert.deepEqual(errors, []);
  console.log("PASS Dock hides on overlap/fullscreen, wakes at the monitor edge twice, restacks without focus, and hides on leaving.");
} finally {
  await browser.close();
}
