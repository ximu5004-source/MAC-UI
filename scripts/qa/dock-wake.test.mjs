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
  const original = window.__TAURI_INTERNALS__.invoke;
  window.__TAURI_INTERNALS__.invoke = async (command, args) => {
    if (command === "state_get_icon_packs") {
      return [{
        id: "dock-icons", metadata: { path: "/art" },
        entries: [{ type: "custom", key: "@macui/weg::folder", icon: { base: "folder.svg" } }],
      }];
    }
    if (command === "state_get_settings") {
      const settings = await original(command, args);
      settings.activeIconPacks = ["dock-icons"];
      return settings;
    }
    if (command === "weg_read_folder" && args.path === "C:\\Fixture") {
      return Array.from({ length: 88 }, (_, i) => ({
        name: "项目" + i, path: args.path + "\\项目" + i, directory: true, modifiedMs: i, createdMs: i,
      }));
    }
    return original(command, args);
  };
  if (widget.id === "@macui/weg-preview") return;
  const invoke = window.__TAURI_INTERNALS__.invoke;
  const menus = new Map();
  widget.webview.listen = async (name, callback) => {
    menus.set(name, callback);
    return () => menus.delete(name);
  };
  window.selectFolderOption = key => {
    const item = window.lastMenu.items.flatMap(group => group.items ?? []).find(entry => entry.key === key);
    menus.get(item.callbackEvent)({ payload: { key } });
  };
  window.selectAppMenuOption = key => {
    const item = window.lastMenu.items.find(entry => entry.key === key);
    if (!item?.callbackEvent) throw new Error("No Dock app menu callback for " + key);
    const callback = menus.get(item.callbackEvent);
    if (!callback) throw new Error("Dock app menu callback is not registered for " + key);
    callback({ payload: { key } });
  };
  const monitor = "fixture-monitor";
  const startupGame = new URLSearchParams(location.search).has("startup-game");
  const fixed = new URLSearchParams(location.search).has("fixed");
  const app = (id, umid = null) => ({
    id, type: "AppOrFile", displayName: id, path: "C:\\Windows\\" + id + ".exe",
    umid, pinned: true, preventPinning: false, relaunch: null,
  });
  const plugins = ["@default/weg-start-menu", "@default/weg-trash-bin"].map(id => ({
    id, target: "@macui/weg", metadata: { displayName: id },
    plugin: { scopes: id.endsWith("trash-bin") ? ["trashbin"] : [], noCanvas: false, render: "", onClick: "", badge: "", tooltip: "" },
  }));
  const screen = { left: 0, top: 0, right: 1100, bottom: 1400 };
  const startupWindow = {
    hwnd: 91, process: { path: "C:\\Fixture\\game.exe" }, monitor, isIconic: false, isFullscreen: false,
    rect: screen,
  };
  const commands = window.dockCommands = [];
  window.dockReadyCalls = [];
  window.dockVisibilityCalls = [];
  widget.decoded = { monitorId: monitor };
  widget.windowId = 32;
  widget.attachPosition = () => {};
  widget.ready = async options => {
    document.documentElement.toggleAttribute("data-widget-hidden", !options.show);
    window.dockReadyCalls.push(options);
  };
  widget.show = async () => {
    document.documentElement.removeAttribute("data-widget-hidden");
    window.dockVisibilityCalls.push("show");
  };
  widget.hide = async () => {
    document.documentElement.setAttribute("data-widget-hidden", "");
    window.dockVisibilityCalls.push("hide");
  };
  widget.window.onDragDropEvent = async () => () => {};
  window.__TAURI_INTERNALS__.invoke = async (command, args) => {
    commands.push(command);
    switch (command) {
      case "trigger_widget": window.lastTrigger = args.payload; return;
      case "get_connected_monitors": return [{ id: monitor, isPrimary: true, scaleFactor: 1,
        rect: screen }];
      case "get_mouse_position": return [350, 150];
      case "get_virtual_desktops": return { switching: false, desktops: [] };
      case "get_self_window_id": return 32;
      case "get_focused_app": return startupGame
        ? { hwnd: startupWindow.hwnd, ownerHwnd: 0, monitor, class: "GameWindow", exe: "C:\\Fixture\\game.exe",
          isFullscreened: false, rect: screen }
        : { hwnd: 71, ownerHwnd: 0, monitor, class: "Browser", exe: "browser.exe", isFullscreened: false,
          rect: { left: 100, top: 100, right: 900, bottom: 600 } };
      case "get_power_mode": return startupGame ? "GameMode" : "Balanced";
      case "get_trash_bin_info": return { itemCount: 0, size: 0 };
      case "get_user_app_windows": return startupGame ? [startupWindow] : [];
      case "state_get_plugins": return fixed ? plugins : [];
      case "state_write_weg_items": window.savedItems = args.items; return;
      case "trigger_context_menu": window.lastMenu = args.menu; return;
      case "weg_close_app":
        window.closedAppHandles ??= [];
        window.closedAppHandles.push(args.hwnd);
        return;
      case "get_user_app_windows_colors": case "get_user_app_windows_previews": return {};
      case "state_get_weg_items": return fixed ? {
        left: [{ type: "Plugin", id: "launcher", plugin: plugins[0].id }, app("explorer", "Microsoft.Windows.Explorer")],
        center: [app("alpha"), app("beta"), { type: "Plugin", id: "bin", plugin: plugins[1].id }],
        right: [{ type: "Folder", id: "mapped", path: "C:\\Fixture" }],
        isReorderDisabled: false,
      } : { left: [], center: [], right: [], isReorderDisabled: false };
      case "state_get_settings": {
        const settings = await invoke(command, args);
        settings.dateFormat = "HH:mm";
        settings.byWidget["@macui/weg"] = {
          size: fixed ? 45 : 48, position: "Bottom", margin: 4, padding: 4, spaceBetweenItems: 4,
          splitWindows: fixed,
          hideMode: "OnOverlap", delayToHide: 5, delayToShow: 5,
        };
        return settings;
      }
      default: return invoke(command, args);
    }
  };
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const errors = [];
  const routeDockPage = async page => {
    page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
    await page.route("http://dock.localhost/**", async route => {
      const pathname = new URL(route.request().url()).pathname;
      if (pathname === "/art/folder.svg") return route.fulfill({ path: "src/static/icons/folder.svg" });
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
  };
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  await routeDockPage(page);
  await page.goto("http://dock.localhost/svelte/weg/index.html");
  const bar = page.locator(".taskbar");
  await bar.waitFor({ timeout: 5000 });
  await page.mouse.move(10, 10);
  const windowChanged = (fullscreen, options = {}) => page.evaluate(({ fullscreen, options }) => {
    const monitor = "fixture-monitor";
    const rect = options.rect || { left: 0, top: 0, right: 1100, bottom: 1400 };
    const className = options.className || "Browser";
    const exe = options.exe || "browser.exe";
    window.emitFixtureEvent("user::windows-changed", [{
      hwnd: 71, process: { path: options.processPath ?? exe }, monitor, isIconic: false, isFullscreen: fullscreen,
      rect,
    }]);
    window.emitFixtureEvent("global-focus-changed", {
      hwnd: 71, ownerHwnd: 0, monitor, class: className, exe, isFullscreened: fullscreen, rect,
    });
  }, { fullscreen, options });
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
  const readyCalls = await page.evaluate(() => window.dockReadyCalls);
  const visibilityCalls = await page.evaluate(() => window.dockVisibilityCalls);
  assert.deepEqual(readyCalls, [{ show: false }]);
  assert.ok(visibilityCalls.includes("show"));
  assert.equal(calls.filter(c => c === "set_self_z_order").length, 2);
  assert.ok(!visibilityCalls.includes("hide") && !calls.includes("request_focus"));

  // A borderless game covers the monitor in GameMode even though it does not report fullscreen.
  await windowChanged(false, {
    className: "GameWindow",
    exe: "C:\\Fixture\\game.exe",
    rect: { left: 7, top: 1, right: 1093, bottom: 1393 },
  });
  await page.evaluate(() => window.emitFixtureEvent("power-mode", "GameMode"));
  await page.waitForSelector(".taskbar.hidden", { state: "attached" });
  await page.waitForFunction(() => window.dockVisibilityCalls.at(-1) === "hide");
  assert.equal(await bar.isVisible(), false);
  const restacksBeforeGameEdge = calls.filter(c => c === "set_self_z_order").length;
  await page.evaluate(() => window.emitFixtureEvent("global-mouse-move", [520, 1399]));
  await page.waitForTimeout(40);
  assert.ok((await bar.getAttribute("class")).split(/\s+/).includes("hidden"));
  assert.equal(await page.evaluate(() => window.dockVisibilityCalls.at(-1)), "hide");
  assert.equal((await page.evaluate(() => window.dockCommands.filter(c => c === "set_self_z_order").length)), restacksBeforeGameEdge);

  // Switching away must restore edge activation even before Windows leaves Game Mode.
  await windowChanged(false, {
    className: "Browser",
    exe: "browser.exe",
    processPath: null,
    rect: { left: 100, top: 100, right: 900, bottom: 600 },
  });
  await page.waitForFunction(() => window.dockVisibilityCalls.at(-1) === "show");
  await page.waitForSelector(".taskbar:not(.hidden)");
  assert.equal(await bar.isVisible(), true);
  await page.evaluate(() => window.emitFixtureEvent("power-mode", "Balanced"));
  await windowChanged(false, { className: "UnrealWindow" });
  await page.waitForFunction(() => window.dockVisibilityCalls.at(-1) === "hide");
  assert.equal(await bar.isVisible(), false);

  // Startup state already points at a borderless game and must hide after ready completes.
  const startupPage = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  await routeDockPage(startupPage);
  await startupPage.goto("http://dock.localhost/svelte/weg/index.html?startup-game");
  const startupBar = startupPage.locator(".taskbar");
  await startupBar.waitFor({ state: "attached", timeout: 5000 });
  await startupPage.waitForFunction(() => window.dockReadyCalls.length === 1 &&
    window.dockVisibilityCalls.at(-1) === "hide");
  await startupPage.evaluate(() => window.emitFixtureEvent("global-mouse-move", [520, 1399]));
  await startupPage.waitForTimeout(40);
  assert.ok((await startupBar.getAttribute("class")).split(/\s+/).includes("hidden"));
  assert.deepEqual(await startupPage.evaluate(() => window.dockReadyCalls), [{ show: false }]);
  assert.deepEqual(await startupPage.evaluate(() => window.dockVisibilityCalls), ["hide"]);
  assert.equal(await startupPage.evaluate(() => window.dockCommands.filter(c => c === "set_self_z_order").length), 0);

  await page.goto("http://dock.localhost/svelte/weg/index.html?fixed");
  // In the app these dimensions are supplied by the runtime theme.
  await page.addStyleTag({ content: `
    .weg-item { display: flex; align-items: center; justify-content: center; padding: 0;
      width: var(--config-item-size); height: var(--config-item-size); }
  ` });
  const order = () => page.locator(".weg-item-drag-container").evaluateAll(nodes =>
    nodes.map(el => el.dataset.itemId).filter(id => !id.startsWith("hardcoded-")));
  const button = id => page.locator('[data-item-id="' + id + '"] .weg-item').first();
  await button("bin").waitFor({ timeout: 5000 });
  const expected = ["explorer", "launcher", "alpha", "beta", "mapped", "bin"];
  assert.deepEqual(await order(), expected);
  const handle = page.locator(".dock-menu-handle");
  assert.equal(await handle.count(), 1);
  assert.equal(await handle.evaluate(el => el.nextElementSibling.dataset.itemId), "mapped");
  assert.ok((await handle.boundingBox()).width >= 24);
  for (const action of [
    () => handle.click(),
    () => handle.click({ button: "right" }),
    () => handle.press("Enter"),
    () => button("mapped").click({ button: "right", modifiers: ["Shift"] }),
    () => button("alpha").click({ button: "right", modifiers: ["Shift"] }),
    () => button("bin").click({ button: "right", modifiers: ["Shift"] }),
  ]) {
    const count = () => page.evaluate(() => window.dockCommands.filter(command => command === "trigger_context_menu").length);
    const before = await count();
    await action();
    assert.equal(await count(), before + 1);
    assert.ok(await page.evaluate(() => window.lastMenu.items.some(entry => entry.key === "add-folder")));
  }
  await button("bin").click({ button: "right" });
  assert.ok(await page.evaluate(() => window.lastMenu.items.some(entry => entry.key === "empty_bin")));
  const renderedOrder = () => page.locator(".weg-items").evaluate(root =>
    Array.from(root.querySelectorAll(".weg-item-drag-container, .dock-menu-handle"))
      .filter(el => el.classList.contains("dock-menu-handle") ||
        (el.dataset.itemId && !el.dataset.itemId.startsWith("hardcoded-")))
      .map(el => el.classList.contains("dock-menu-handle") ? "handle" : el.dataset.itemId));
  const assertDockSections = async (pinned = ["alpha", "beta"], running = [], folders = ["mapped"]) => {
    assert.deepEqual(await renderedOrder(), ["explorer", "launcher", ...pinned, "handle", ...running, ...folders, "bin"]);
  };
  await assertDockSections();
  await page.evaluate(() => window.emitFixtureEvent("user::windows-changed", [{
    hwnd: 900,
    process: { path: "C:\\Fixture\\temporary.exe" },
    appName: "Temporary App",
    umid: null,
    monitor: "fixture-monitor",
    rect: { left: 100, top: 100, right: 500, bottom: 500 },
    isFullscreen: false,
    isIconic: false,
  }]));
  const temporaryApp = page.locator('.weg-item[aria-label="Temporary App"]');
  await temporaryApp.waitFor({ timeout: 5000 });
  const temporaryId = await temporaryApp.evaluate(el => el.closest(".weg-item-drag-container").dataset.itemId);
  await assertDockSections(undefined, [temporaryId]);
  const invokeTemporaryMenuAction = async key => {
    await temporaryApp.click({ button: "right" });
    assert.ok(await page.evaluate(menuKey => window.lastMenu.items.some(entry => entry.key === menuKey), key),
      `temporary app menu offers ${key}`);
    await page.evaluate(menuKey => window.selectAppMenuOption(menuKey), key);
  };
  await invokeTemporaryMenuAction("pin");
  await page.locator('.dock-menu-handle + [data-item-id="mapped"]').waitFor({ timeout: 4000 });
  await assertDockSections(["alpha", "beta", temporaryId]);
  await invokeTemporaryMenuAction("unpin");
  await page.locator(`.dock-menu-handle + [data-item-id="${temporaryId}"]`).waitFor({ timeout: 4000 });
  await assertDockSections(undefined, [temporaryId]);
  await invokeTemporaryMenuAction("close");
  await page.waitForFunction(() => window.closedAppHandles?.includes(900));
  await page.evaluate(() => window.emitFixtureEvent("user::windows-changed", []));
  await temporaryApp.waitFor({ state: "detached", timeout: 5000 });
  assert.deepEqual(await order(), expected);
  await assertDockSections();
  console.log("PASS Dock keeps pinned apps before the divider and running apps, mapped folders and Trash after it.");
  console.log("PASS Dock menu opens from the divider and Shift-right-click while item menus remain available.");
  async function dragToBeta(id) {
    const from = await button(id).boundingBox();
    const to = await button("beta").boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 18 });
    await page.waitForTimeout(160);
    const dragging = await page.locator(".weg-item-drag-container.dragging").count();
    await page.mouse.up();
    await page.waitForTimeout(280);
    return dragging;
  }
  for (const id of ["explorer", "launcher", "bin"]) {
    assert.equal(await button(id).isEnabled(), true, id);
    assert.equal(await dragToBeta(id), 0, id);
    assert.deepEqual(await order(), expected);
  }
  assert.equal(await dragToBeta("alpha"), 1);
  assert.deepEqual(await order(), ["explorer", "launcher", "beta", "alpha", "mapped", "bin"]);
  await page.evaluate(() => {
    window.emitFixtureEvent("weg::add-folder", { type: "Folder", id: "another", path: "C:\\Other" });
    window.emitFixtureEvent("user::windows-changed", [1, 2].map(hwnd => ({
      hwnd, process: { path: "C:\\Windows\\explorer.exe" }, appName: "File Explorer", umid: "Microsoft.Windows.Explorer",
      monitor: "fixture-monitor", rect: { left: 100, top: 100, right: 500, bottom: 500 }, isFullscreen: false, isIconic: false,
    })));
  });
  await page.waitForFunction(() => window.savedItems?.right.some(item => item.id === "another"), null, { timeout: 5000 });
  assert.equal(await page.locator('[data-item-id="explorer"] .weg-item').count(), 1);
  assert.deepEqual(await order(), ["explorer", "launcher", "beta", "alpha", "another", "mapped", "bin"]);
  await assertDockSections(["beta", "alpha"], [], ["another", "mapped"]);
  assert.deepEqual(await page.evaluate(() => window.savedItems.right.map(item => item.id)), ["another", "mapped", "bin"]);
  await button("explorer").click({ button: "right", timeout: 4000 });
  assert.equal(await page.evaluate(() => window.lastMenu.items.some(entry => entry.key === "unpin")), false);
  console.log("PASS Dock keeps Explorer, Launchpad and Trash in place during reordering and folder mapping.");

  const preview = await browser.newPage({ viewport: { width: 780, height: 720 } });
  await routeDockPage(preview);
  await preview.goto("http://dock.localhost/svelte/weg-preview/index.html");
  await preview.waitForSelector("html[data-widget-ready]");
  await preview.evaluate(() => localStorage.setItem("macui.dock.view.c:\\fixture", "grid"));
  const capture = async (locator, name) => {
    if (!process.env.MACUI_QA_OUTPUT) return;
    await fs.mkdir(process.env.MACUI_QA_OUTPUT, { recursive: true });
    await locator.screenshot({ path: path.join(process.env.MACUI_QA_OUTPUT, name + ".png"), animations: "disabled" });
  };
  const choose = async (id, key) => {
    await button(id).click({ button: "right", timeout: 4000 });
    await page.evaluate(option => window.selectFolderOption(option), key);
  };
  const open = async (id, view, folderPath) => {
    await page.evaluate(() => { window.lastTrigger = null; });
    await button(id).click({ timeout: 4000 });
    await page.waitForFunction(() => window.lastTrigger?.customArgs?.folderPath, null, { timeout: 4000 });
    const payload = await page.evaluate(() => window.lastTrigger);
    assert.equal(payload.customArgs.folderPath, folderPath);
    await preview.evaluate(data => window.openIslandFixture(data), payload);
    await preview.waitForFunction(({ view, folderPath }) => {
      const folder = document.querySelector("section.folder");
      return folder?.dataset.view === view && folder.getAttribute("aria-label") === folderPath &&
        !!folder.querySelector("button.file:not(.explorer)");
    }, { view, folderPath }, { timeout: 4000 });
    await capture(preview.locator("section.folder"), id + "-" + view);
    await preview.keyboard.press("Escape");
  };
  await choose("mapped", "folder-display-folder");
  await button("mapped").locator(".stack").waitFor({ state: "detached", timeout: 4000 });
  const checkArtwork = async count => {
    const images = button("mapped").locator(".folder-tile img");
    assert.equal(await images.count(), count);
    await images.evaluateAll(nodes => Promise.all(nodes.map(img => img.decode())));
    assert.ok(await images.evaluateAll(nodes => nodes.every(img =>
      new URL(img.src).pathname === "/art/folder.svg" && img.naturalWidth === 128
    )));
  };
  await checkArtwork(1);
  await capture(button("mapped"), "dock-folder");
  await choose("mapped", "folder-display-stack");
  await button("mapped").locator(".stack > span:nth-child(3)").waitFor({ timeout: 4000 });
  await checkArtwork(3);
  const layers = await button("mapped").locator(".stack > span").evaluateAll(nodes =>
    nodes.map(node => node.getBoundingClientRect().toJSON()));
  assert.equal(layers.length, 3);
  assert.ok(layers[1].x < layers[0].x && layers[2].x > layers[0].x);
  assert.ok(layers[0].y > layers[1].y && layers[1].y > layers[2].y);
  await capture(button("mapped"), "dock-stack");
  await choose("mapped", "folder-view-list");
  await open("mapped", "list", "C:\\Fixture");
  await choose("mapped", "folder-view-fan");
  await open("mapped", "fan", "C:\\Fixture");
  await choose("another", "folder-view-list");
  await open("another", "list", "C:\\Other");
  await open("mapped", "fan", "C:\\Fixture");
  await choose("mapped", "folder-view-grid");
  await open("mapped", "grid", "C:\\Fixture");
  console.log("PASS Dock menu selections reach an isolated preview and persist separately for each folder.");
  const applyMotion = async motion => {
    await page.mouse.move(5, 5);
    await page.evaluate(async values => {
      const settings = await window.__TAURI_INTERNALS__.invoke("state_get_settings");
      Object.assign(settings.byWidget["@macui/weg"], { spaceBetweenItems: 16, ...values });
      window.emitFixtureEvent("settings-changed", settings);
    }, motion);
    await page.waitForFunction(values => {
      const style = getComputedStyle(document.querySelector(".taskbar"));
      return style.getPropertyValue("--dock-bounce-height").trim() === values.launchBounceHeight + "%" &&
        style.getPropertyValue("--dock-hover-duration").trim() === values.hoverDuration + "ms";
    }, motion, { timeout: 3000 });
  };
  const magnified = button("alpha");
  await applyMotion({ hoverMagnification: 160, hoverRange: 100, hoverDuration: 0, launchBounceHeight: 75 });
  await magnified.hover();
  await page.waitForFunction(() =>
    document.querySelector('[data-item-id="alpha"] .weg-item').getBoundingClientRect().width > 71,
    null, { timeout: 3000 });
  assert.equal((await button("beta").boundingBox()).width, 45);
  await magnified.evaluate(node => node.classList.add("launching"));
  assert.match(await magnified.evaluate(node => getComputedStyle(node).animationName), /dock-launch/);
  await applyMotion({ hoverMagnification: 100, hoverRange: 400, hoverDuration: 240, launchBounceHeight: 0 });
  await magnified.hover();
  assert.equal(await magnified.evaluate(node => getComputedStyle(node).animationName), "none");
  assert.equal(await magnified.evaluate(node => getComputedStyle(node.parentElement).transitionDuration), "0.24s");
  await page.waitForTimeout(400);
  assert.equal((await magnified.boundingBox()).width, 45);
  console.log("PASS Dock applies motion settings without reloading, including disabled hover and bounce.");
  for (const position of ["Left", "Right", "Top", "Bottom"]) {
    await applyMotion({ position, hoverDuration: 0, launchBounceHeight: 0 });
    await page.locator(".taskbar." + position.toLowerCase()).waitFor();
    const rect = await handle.boundingBox();
    const horizontal = position === "Top" || position === "Bottom";
    assert.ok(rect.width >= 24 && rect.height >= 24, position);
    assert.ok(horizontal ? rect.height > rect.width : rect.width > rect.height, position);
    await page.evaluate(() => { window.lastMenu = null; });
    await handle.click({ button: "right", timeout: 4000 });
    assert.ok(await page.evaluate(() => window.lastMenu.items.some(entry => entry.key === "settings")), position);
  }
  assert.deepEqual(errors, []);
  console.log("PASS Dock preserves normal edge wake, stays hidden for borderless games, restores after switching out, and starts hidden when a game is active.");
} finally {
  await browser.close();
}
