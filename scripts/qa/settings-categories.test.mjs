import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MACUI_PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const dist = path.join(root, "dist");
const output = process.env.MACUI_QA_OUTPUT || path.join(root, "target/qa/settings-categories");
await fs.mkdir(output, { recursive: true });

function resource(file) {
  const schema = yaml.DEFAULT_SCHEMA.extend([
    new yaml.Type("!extend", { kind: "scalar", construct: (name) => resource(path.resolve(path.dirname(file), name)) }),
    new yaml.Type("!include", {
      kind: "scalar",
      construct: (name) => readFileSync(path.resolve(path.dirname(file), name), "utf8"),
    }),
  ]);
  return yaml.load(readFileSync(file, "utf8"), { schema });
}
function normalizeSettings(definitions = []) {
  const types = {
    switch: "Switch",
    select: "Select",
    text: "InputText",
    "input-text": "InputText",
    number: "InputNumber",
    "input-number": "InputNumber",
    range: "Range",
    color: "Color",
    font: "Font",
  };
  return definitions.map((definition) => {
    if (definition.group) {
      return { group: { ...definition.group, items: normalizeSettings(definition.group.items) } };
    }
    return {
      ...definition,
      type: types[definition.type] || definition.type,
      subtype: definition.subtype ? definition.subtype[0].toUpperCase() + definition.subtype.slice(1) : "List",
    };
  });
}
const widgets = [
  "dynamic-island",
  "desktop-shell",
  "weg",
  "toolbar",
  "apps-menu",
  "task-switcher",
  "flyouts",
  "wallpaper-manager",
].map((folder) => {
  const widget = resource(path.join(root, "src/static/widgets", folder, "metadata.yml"));
  return {
    plugins: [],
    shortcuts: [],
    hidden: false,
    ...widget,
    settings: normalizeSettings(widget.settings),
    metadata: { ...widget.metadata, bundled: true },
  };
});
const byWidget = Object.fromEntries(widgets.map((widget) => [widget.id, { enabled: true }]));
byWidget["@macui/settings"] = { enabled: true, appearanceMode: "auto", colorScheme: "light" };
Object.assign(byWidget["@macui/weg"], {
  size: 48,
  position: "Bottom",
  mode: "MinContent",
  margin: 8,
  padding: 8,
  spaceBetweenItems: 8,
  hideMode: "Never",
  windowAnimation: "Genie",
  middleClickAction: "OpenNewInstance",
  delayToHide: 200,
  delayToShow: 100,
});
Object.assign(byWidget["@macui/fancy-toolbar"], {
  itemSize: 24,
  margin: 0,
  padding: 4,
  position: "Top",
  hideMode: "Never",
  delayToHide: 200,
  delayToShow: 100,
});
// A pre-upgrade settings file can still contain the retired widget.
byWidget["@macui/window-manager"] = { enabled: true };
Object.assign(byWidget["@macui/wallpaper-manager"], {
  interval: 3600,
  randomize: false,
  multimonitorBehaviour: "PerMonitor",
  coveragePauseThreshold: .9,
});
const data = {
  language: "zh-CN",
  byWidget,
  byApp: [],
  byWallpaper: {},
  monitorsV3: {},
  wallpaperCollections: [],
  activeIconPacks: [],
  devTools: false,
  dateFormat: "YYYY-MM-DD",
  startOfWeek: "Monday",
  pollingInterval: 1,
  hardwareAcceleration: true,
  performanceMode: { default: "Disabled", onBattery: "Minimal", onEnergySaver: "Extreme" },
  shortcuts: { enabled: true, shortcuts: {} },
};

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 740 } });
  const errors = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error.message);
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://settings.localhost") return route.abort();
    const file = path.resolve(dist, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(dist + path.sep)) return route.abort();
    if (url.pathname === "/vanilla/entry-point/index.js") {
      return route.fulfill({ contentType: "application/javascript", body: "import '/react/settings/index.js'" });
    }
    try {
      await route.fulfill({
        body: await fs.readFile(file),
        contentType: {
          ".js": "application/javascript",
          ".css": "text/css",
          ".html": "text/html",
          ".svg": "image/svg+xml",
          ".json": "application/json",
          ".png": "image/png",
        }[path.extname(file)] || "application/octet-stream",
      });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
  await page.addInitScript(({ data, widgets }) => {
    const persisted = localStorage.getItem("qa-settings");
    if (persisted) Object.assign(data, JSON.parse(persisted));
    window.exitCalls = [];
    const noop = async () => {};
    window.__MACUI_WIDGET = { id: "@macui/settings", settings: [] };
    window.__MACUI_WIDGET_INSTANCE = {
      id: "@macui/settings",
      decoded: {},
      init: noop,
      ready: noop,
      show: noop,
      onTrigger: noop,
      window: new Proxy({}, { get: () => noop }),
      webview: { listen: noop },
    };
    let nextId = 0;
    const callbacks = new Map();
    window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
    const listeners = new Map();
    window.desktopControls = {
      arrangeMode: "category",
      iconSize: 64,
      snapToGrid: true,
      showGrid: false,
      layoutLocked: false,
      glassTransparency: 88,
      glassBlur: 35,
      snapBoxes: true,
      horizontalSpacing: 8,
      verticalSpacing: 10,
    };
    window.desktopPatches = [];
    const publish = (name, payload) => {
      for (const [id, listener] of listeners) {
        if (listener.event === name) callbacks.get(listener.handler)?.({ event: name, id, payload });
      }
    };
    window.publishDesktopControls = (patch) => {
      Object.assign(window.desktopControls, patch);
      publish("macui-desktop-controls-changed", structuredClone(window.desktopControls));
    };
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "settings" }, currentWebview: { label: "settings" } },
      transformCallback: (callback) => {
        const id = ++nextId;
        callbacks.set(id, callback);
        return id;
      },
      unregisterCallback() {},
      convertFileSrc: (p) => p,
      invoke: (command, args) =>
        Promise.resolve().then(() => {
          if (command === "plugin:event|listen") {
            const id = ++nextId;
            listeners.set(id, args);
            return id;
          }
          if (command === "plugin:event|unlisten") {
            listeners.delete(args.eventId);
            return;
          }
          if (command === "plugin:event|emit" && args.event === "macui-desktop-controls-request") {
            const request = args.payload;
            if (request.patch) {
              window.desktopPatches.push(request.patch);
              Object.assign(window.desktopControls, request.patch);
            }
            publish("macui-desktop-controls-response", {
              id: request.id,
              controls: structuredClone(window.desktopControls),
            });
            return;
          }
          if (command === "plugin:process|exit") {
            window.exitCalls.push(args);
            return;
          }
          if (command === "set_frosted_regions") {
            window.lastFrost = structuredClone(args);
            return;
          }
          if (command === "state_write_settings") {
            if (window.failSave) throw new Error("Test storage is unavailable");
            window.lastSaved = structuredClone(args.settings);
            Object.assign(data, structuredClone(args.settings));
            localStorage.setItem("qa-settings", JSON.stringify(args.settings));
            return;
          }
          if (["state_get_default_settings", "state_get_settings"].includes(command)) return structuredClone(data);
          if (command === "state_get_widgets") return widgets;
          if (command === "trigger_widget") { window.lastTrigger = args.payload; return; }
          if (command === "get_system_colors") {
            return Object.fromEntries(
              [
                "accent",
                "accent_light",
                "accent_lighter",
                "accent_lightest",
                "accent_dark",
                "accent_darker",
                "accent_darkest",
              ].map((key) => [key, { r: 23, g: 92, b: 211, a: 255 }]),
            );
          }
          if (command === "state_get_default_monitor_settings") return { byWidget: {}, byWorkspace: {} };
          if (command === "get_connected_monitors") {
            return [{
              id: "display-1",
              name: "Display 1",
              isPrimary: true,
              rect: { left: 0, top: 0, right: 1920, bottom: 1080 },
            }];
          }
          if (command === "get_virtual_desktops") return { monitors: {} };
          if (command === "get_auto_start_status" || command === "is_touch_primary") return false;
          if (command === "read_data_file") return JSON.stringify({ welcomeShown: true, alreadyReviewed: true });
          if (command.startsWith("plugin:event|")) return ++nextId;
          if (command.startsWith("plugin:app|")) return "4.1.1";
          if (command.startsWith("plugin:path|")) return "";
          return [];
        }),
    };
    document.addEventListener("DOMContentLoaded", () => {
      document.documentElement.dataset.widgetId = "@macui/settings";
    });
  }, { data, widgets });
  const navigate = async (route) => {
    await page.evaluate((value) => {
      location.hash = value;
    }, route);
    await page.waitForTimeout(250);
  };
  const pageSectionOrder = {
    "/system": ["general", "performance", "developer"],
    "/appearance": ["appearance"],
    "/wallpapers": ["wallpaper-manager", "wallpapers"],
    "/desktop": ["desktop-shell"],
    "/dock": ["weg", "material", "apps-menu"],
    "/toolbar": ["fancy-toolbar", "dynamic-island"],
    "/notifications": ["flyouts"],
    "/windows": ["task-switcher", "shortcuts"],
    "/extras": ["extras"],
  };
  const assertSectionStack = async (route, targetSection) => {
    const sections = await page.locator("main").evaluate((main) => {
      const nodes = Array.from(main.querySelectorAll("[data-section]")).filter(
        (node) => !node.parentElement?.closest("[data-section]"),
      );
      const mainRect = main.getBoundingClientRect();
      return {
        mainTop: mainRect.top,
        mainBottom: mainRect.bottom,
        scrollTop: main.scrollTop,
        scrollHeight: main.scrollHeight,
        clientHeight: main.clientHeight,
        headingVisible: !!main.querySelector("h1")?.getClientRects().length,
        sections: nodes.map((node) => {
          const bounds = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return {
            id: node.dataset.section,
            top: bounds.top,
            visible: node.getClientRects().length > 0 && style.display !== "none" && style.visibility !== "hidden"
              && node.getAttribute("aria-hidden") !== "true",
          };
        }),
      };
    });
    const expected = pageSectionOrder[route];
    assert.deepEqual(sections.sections.map(({ id }) => id), expected, `${route} renders every section in order`);
    assert.ok(sections.sections.every(({ visible }) => visible), `${route} keeps all sections mounted and visible`);
    for (let index = 1; index < sections.sections.length; index++) {
      assert.ok(sections.sections[index].top > sections.sections[index - 1].top, `${route} stacks sections vertically`);
    }
    assert.equal(await page.locator('main [role="group"] a, main [role="tab"], main [role="tablist"]').count(), 0,
      `${route} has no secondary section bar`);
    if (targetSection) {
      const target = sections.sections.find(({ id }) => id === targetSection);
      assert.ok(target, `${route} contains ${targetSection}`);
      assert.ok(target.top >= sections.mainTop - 2, `${route}?section=${targetSection} target is not above the page`);
      assert.ok(target.top < sections.mainBottom, `${route}?section=${targetSection} target remains visible`);
      const alignedAtTop = target.top <= sections.mainTop + 24;
      const atScrollEnd = sections.scrollTop + sections.clientHeight >= sections.scrollHeight - 2;
      const firstSectionAtTop = sections.sections.indexOf(target) === 0 && sections.scrollTop <= 2
        && sections.headingVisible;
      const contentFits = sections.scrollHeight <= sections.clientHeight + 2;
      assert.ok(alignedAtTop || atScrollEnd || firstSectionAtTop || contentFits,
        `${route}?section=${targetSection} brings its content into view`);
    }
  };
  await page.goto("http://settings.localhost/react/settings/index.html#/");
  await page.getByRole("heading", { name: "设置概览", exact: true }).waitFor();
  await page.locator("#splashscreen").waitFor({ state: "hidden" });
  const welcome = page.getByRole("button", { name: "开始使用", exact: true });
  if (await welcome.isVisible()) await welcome.click();
  const navRoutes = [
    "/",
    "/system",
    "/appearance",
    "/wallpapers",
    "/desktop",
    "/dock",
    "/toolbar",
    "/notifications",
    "/windows",
    "/extras",
  ];
  for (const name of ["最小化", "最大化或还原", "关闭"]) {
    const control = await page.getByRole("button", { name, exact: true }).evaluate((el) => {
      const button = el.getBoundingClientRect();
      const icon = el.querySelector("svg").getBoundingClientRect();
      return {
        width: button.width,
        height: button.height,
        radius: getComputedStyle(el).borderTopLeftRadius,
        horizontalOffset: icon.x + icon.width / 2 - button.x - button.width / 2,
        verticalOffset: icon.y + icon.height / 2 - button.y - button.height / 2,
      };
    });
    assert.equal(control.width, control.height, name);
    assert.equal(control.radius, "50%", name);
    assert.ok(Math.abs(control.horizontalOffset) < 0.5, name);
    assert.ok(Math.abs(control.verticalOffset) < 0.5, name);
  }
  for (const width of [1568, 1000, 720]) {
    await page.setViewportSize({ width, height: 740 });
    await navigate("/");
    const nav = page.locator('nav[data-settings-nav]');
    await nav.waitFor({ state: "visible" });
    const observedRoutes = await nav.locator("a").evaluateAll((links) =>
      links.map((link) => link.getAttribute("href").split("#").at(-1).split("?")[0] || "/")
    );
    assert.deepEqual(observedRoutes, navRoutes, "settings navigation routes");
    assert.ok(
      await nav.locator("a").evaluateAll((links) => links.every((link) => link.getClientRects().length > 0)),
      "settings navigation links are visible",
    );
    assert.equal(await page.locator("main h1").innerText(), "设置概览");
    await page.screenshot({ path: path.join(output, `home-${width}.png`) });
    for (const route of navRoutes.slice(1)) {
      await nav.locator(`a[href="#${route}"]`).click();
      const heading = page.locator("main h1");
      await heading.waitFor({ state: "visible" });
      assert.ok((await heading.innerText()).trim().length > 0, `${route} has a main heading`);
      assert.equal(await nav.locator('a[aria-current="page"]').getAttribute("href"), `#${route}`);
      await assertSectionStack(route);
      if (route === "/system") {
        assert.equal(await page.locator('main [data-section="monitors"]').count(), 0);
        assert.equal(await page.locator('main [data-section="applications"]').count(), 0);
        assert.equal(await page.getByText(/^Twm -/).count(), 0);
        const insets = await page.evaluate(() => {
          const shell = document.querySelector(".mac-settings-surface").getBoundingClientRect();
          const header = document.querySelector("header").getBoundingClientRect();
          const main = document.querySelector("main").getBoundingClientRect();
          return [header.top - shell.top, shell.right - header.right, main.right - header.right];
        });
        assert.ok(Math.abs(insets[0] - 12) < 1, "header has a 12px top inset");
        assert.ok(Math.abs(insets[1] - 12) < 1, "header has a 12px outer right inset");
        assert.ok(Math.abs(insets[2]) < 1, "header aligns with the right panel edge");
      }
      if (route === "/windows") {
        assert.equal(await page.locator('main [data-section="window-manager"]').count(), 0);
      }
      const dimensions = await page.locator("main").evaluate((el) => ({
        content: el.scrollWidth,
        width: el.clientWidth,
        bottom: el.getBoundingClientRect().bottom,
        documentWidth: document.documentElement.scrollWidth,
      }));
      assert.ok(dimensions.content <= dimensions.width + 2, `${route} fits ${width}px`);
      assert.ok(dimensions.documentWidth <= width + 2, `${route} keeps the window within ${width}px`);
      assert.equal(dimensions.bottom, 740);
      await page.screenshot({ path: path.join(output, `${route.slice(1) || "home"}-${width}.png`), animations: "disabled" });
    }
  }
  await page.setViewportSize({ width: 1568, height: 1290 });
  await navigate("/appearance");
  await page.screenshot({ path: path.join(output, "appearance-tall.png"), animations: "disabled" });
  await page.setViewportSize({ width: 1000, height: 740 });
  await navigate("/system");
  await assertSectionStack("/system");
  assert.equal(await page.locator('main [data-section="monitors"]').count(), 0);
  assert.equal(await page.locator('main [data-section="applications"]').count(), 0);
  await navigate("/wallpapers");
  assert.ok(page.url().endsWith("#/wallpapers"), "wallpapers is a canonical route");
  await assertSectionStack("/wallpapers");
  for (const [route, sectionIds] of Object.entries(pageSectionOrder)) {
    if (["/appearance", "/extras"].includes(route)) continue;
    for (const sectionId of sectionIds) {
      await navigate(`${route}?section=${sectionId}`);
      await assertSectionStack(route, sectionId);
    }
  }
  await navigate("/desktop");
  await assertSectionStack("/desktop");
  for (const [key, name] of [["weather", "天气"], ["tasks", "待办事项"], ["calendar", "日历"], ["clock", "时钟"], ["widgetPositionsLocked", "锁定小组件位置"]]) {
    const toggle = page.getByRole("switch", { name, exact: true });
    await toggle.click();
    await page.waitForFunction(key => window.desktopControls[key] === true, key);
    assert.equal(await toggle.getAttribute("aria-checked"), "true");
  }
  const transparency = page.getByRole("slider", { name: "玻璃透明度", exact: true });
  await transparency.focus();
  await page.keyboard.press("End");
  assert.deepEqual(await page.evaluate(() => window.desktopPatches.at(-1)), { glassTransparency: 100 });
  const frost = page.getByRole("slider", { name: "磨砂强度", exact: true });
  await frost.focus();
  await page.keyboard.press("Home");
  assert.deepEqual(await page.evaluate(() => window.desktopPatches.at(-1)), { glassBlur: 0 });
  const edgeSwitch = page.getByRole("switch", { name: "整理盒边缘吸附", exact: true });
  await edgeSwitch.click();
  assert.deepEqual(await page.evaluate(() => window.desktopPatches.at(-1)), { snapBoxes: false });
  const horizontalSpacing = page.getByRole("spinbutton", { name: "水平间距", exact: true });
  await horizontalSpacing.focus();
  await page.keyboard.press("ArrowUp");
  assert.deepEqual(await page.evaluate(() => window.desktopPatches.at(-1)), { horizontalSpacing: 9 });
  const gridSwitch = page.getByRole("switch", { name: "显示网格", exact: true });
  await gridSwitch.click();
  assert.deepEqual(await page.evaluate(() => window.desktopPatches.at(-1)), { showGrid: true });
  await page.evaluate(() => window.publishDesktopControls({ showGrid: false, layoutLocked: true }));
  assert.equal(await gridSwitch.getAttribute("aria-checked"), "false");
  assert.equal(
    await page.getByRole("switch", { name: "锁定整理框", exact: true }).getAttribute("aria-checked"),
    "true",
  );
  await navigate("/dock");
  await assertSectionStack("/dock");
  await navigate("/dock?section=apps-menu");
  await assertSectionStack("/dock", "apps-menu");
  await page.waitForURL((url) => url.hash === "#/dock?section=apps-menu");
  const desktopSwitch = page.locator('[data-section="apps-menu"] [role="switch"]').first();
  const before = await desktopSwitch.getAttribute("aria-checked");
  await desktopSwitch.click();
  await page.locator('nav[data-settings-nav] a[href="#/"]').click();
  await page.locator('nav[data-settings-nav] a[href="#/dock"]').click();
  await navigate("/dock?section=apps-menu");
  await assertSectionStack("/dock", "apps-menu");
  assert.notEqual(await desktopSwitch.getAttribute("aria-checked"), before);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  assert.equal(await page.evaluate(() => window.lastSaved.byWidget["@macui/apps-menu"].enabled), before !== "true");
  await desktopSwitch.click();
  await page.getByRole("button", { name: "撤销更改", exact: true }).click();
  assert.notEqual(await desktopSwitch.getAttribute("aria-checked"), before);
  await navigate("/dock?section=material");
  await assertSectionStack("/dock", "material");
  assert.equal(await page.locator('main [data-mac-material="dock"]').count(), 1);
  await navigate("/dock");
  await assertSectionStack("/dock");
  const previewIcon = page.locator("[data-dock-preview] > span").nth(2);
  const restingWidth = (await previewIcon.boundingBox()).width;
  await previewIcon.hover();
  await page.waitForFunction(width => {
    const icon = document.querySelector("[data-dock-preview]").children[2];
    return icon.getBoundingClientRect().width > width * 1.35;
  }, restingWidth, { timeout: 3000 });
  await page.getByRole("button", { name: "播放动画", exact: true }).click();
  assert.ok(await previewIcon.evaluate(icon => icon.getAnimations().some(animation => animation.id === "dock-preview-hop")));
  await page.locator('[data-section="weg"] [data-setting]:has([data-dock-preview])').first()
    .screenshot({ path: path.join(output, "dock-animation-controls.png") });
  const range = page.getByRole("slider", { name: "Dock 整体大小", exact: true });
  await range.focus();
  await page.keyboard.press("End");
  assert.equal(await range.inputValue(), "128");
  const large = await page.locator("[data-dock-preview] > span").first().evaluate((el) =>
    el.getBoundingClientRect().width
  );
  await page.keyboard.press("Home");
  const small = await page.locator("[data-dock-preview] > span").first().evaluate((el) =>
    el.getBoundingClientRect().width
  );
  assert.ok(large > small * 3, "size preview follows the range input");
  await page.getByRole("button", { name: "右侧", exact: true }).click();
  assert.equal(await page.locator("[data-dock-preview]").getAttribute("data-side"), "Right");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  assert.equal(await page.evaluate(() => window.lastSaved.byWidget["@macui/weg"].position), "Right");
  assert.equal(await page.evaluate(() => window.lastSaved.byWidget["@macui/weg"].size), 16);
  const dockAnimationRanges = [
    ["dock-hoverMagnification", "hoverMagnification", 100, 180, 144, 180, 100],
    ["dock-hoverRange", "hoverRange", 100, 400, 216, 400, 100],
    ["dock-hoverDuration", "hoverDuration", 0, 400, 120, 0, 400],
    ["dock-launchBounceHeight", "launchBounceHeight", 0, 100, 62, 100, 0],
  ];
  const savedDockAnimations = Object.fromEntries(dockAnimationRanges.map(([, key, , , , saved]) => [key, saved]));
  const initialDockAnimationValues = Object.fromEntries(dockAnimationRanges.map(([, key, , , initial]) => [key, initial]));
  for (const [id, key, minimum, maximum, initial] of dockAnimationRanges) {
    const slider = page.locator(`#${id}`);
    assert.equal(await slider.getAttribute("type"), "range", id);
    assert.equal(await slider.getAttribute("min"), String(minimum), id);
    assert.equal(await slider.getAttribute("max"), String(maximum), id);
    assert.equal(await slider.inputValue(), String(initial), `${key} default`);
  }
  for (const [id, , minimum, , , saved] of dockAnimationRanges) {
    const slider = page.locator(`#${id}`);
    await slider.focus();
    await page.keyboard.press(saved === minimum ? "Home" : "End");
    assert.equal(await slider.inputValue(), String(saved), id);
  }
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.waitForFunction((expected) =>
    Object.entries(expected).every(([key, value]) => window.lastSaved?.byWidget?.["@macui/weg"]?.[key] === value),
    savedDockAnimations,
  );
  for (const [id, , minimum, , , , changed] of dockAnimationRanges) {
    const slider = page.locator(`#${id}`);
    await slider.focus();
    await page.keyboard.press(changed === minimum ? "Home" : "End");
    assert.equal(await slider.inputValue(), String(changed), id);
  }
  await page.getByRole("button", { name: "撤销更改", exact: true }).click();
  for (const [id, key, , , , saved] of dockAnimationRanges) {
    assert.equal(await page.locator(`#${id}`).inputValue(), String(saved), key);
  }
  const dockSizeForReset = page.getByRole("slider", { name: "Dock 整体大小", exact: true });
  await dockSizeForReset.focus();
  await page.keyboard.press("End");
  assert.equal(await dockSizeForReset.inputValue(), "128");
  await page.getByRole("button", { name: "恢复默认动画", exact: true }).click();
  for (const [id, key] of dockAnimationRanges) {
    assert.equal(await page.locator(`#${id}`).inputValue(), String(initialDockAnimationValues[key]), key);
  }
  assert.equal(await dockSizeForReset.inputValue(), "128", "reset leaves the pending Dock size unchanged");
  assert.equal(await page.locator("[data-dock-preview]").getAttribute("data-side"), "Right");
  await page.getByRole("button", { name: "撤销更改", exact: true }).click();
  for (const [id, key, , , , saved] of dockAnimationRanges) {
    assert.equal(await page.locator(`#${id}`).inputValue(), String(saved), key);
  }
  assert.equal(await dockSizeForReset.inputValue(), "16");
  assert.equal(await page.locator("[data-dock-preview]").getAttribute("data-side"), "Right");
  await page.getByRole("button", { name: "底部", exact: true }).click();
  await page.evaluate(() => {
    window.failSave = true;
  });
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  assert.ok(await page.getByRole("dialog").innerText().then((text) => text.includes("设置保存失败")));
  await page.getByRole("dialog").getByRole("button").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.evaluate(() => {
    window.failSave = false;
  });
  await page.getByRole("button", { name: "撤销更改", exact: true }).click();
  assert.equal(await page.locator("[data-dock-preview]").getAttribute("data-side"), "Right");
  for (const viewport of [{ width: 720, height: 520 }, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport);
    const bounds = await page.locator("main").evaluate((element) => ({
      bottom: element.getBoundingClientRect().bottom,
      width: element.clientWidth,
      content: element.scrollWidth,
    }));
    assert.equal(bounds.bottom, viewport.height);
    assert.ok(bounds.content <= bounds.width + 2);
  }
  await page.setViewportSize({ width: 1000, height: 740 });
  await navigate("/toolbar");
  await assertSectionStack("/toolbar");
  await navigate("/toolbar?section=dynamic-island");
  await assertSectionStack("/toolbar", "dynamic-island");
  await page.getByRole("heading", { name: "灵动岛", exact: true }).waitFor();
  const islandHover = page.getByRole("switch", { name: "悬停展开", exact: true });
  assert.equal(await islandHover.getAttribute("aria-checked"), "false");
  assert.equal(await page.getByRole("spinbutton", { name: "悬停延迟（毫秒）" }).inputValue(), "350");
  assert.equal(await page.getByRole("switch", { name: "展开时轻微回弹" }).getAttribute("aria-checked"), "true");
  await page.getByRole("combobox", { name: "动画速度" }).waitFor();
  await page.getByRole("combobox", { name: "空闲胶囊显示" }).waitFor();
  await islandHover.click();
  await page.getByRole("button", { name: "保存", exact: true }).click();
  assert.equal(await page.evaluate(() => window.lastSaved.byWidget["@macui/dynamic-island"].openOnHover), true);
  await page.getByRole("button", { name: "打开灵动岛", exact: true }).click();
  assert.equal(await page.evaluate(() => window.lastTrigger.id), "@macui/dynamic-island");
  await navigate("/toolbar?section=flyouts");
  assert.ok(page.url().endsWith("#/notifications"), "legacy flyout settings route redirects to notifications");
  const messages = page.getByRole("switch", { name: "新消息提醒", exact: true });
  await messages.waitFor();
  assert.equal(await messages.getAttribute("aria-checked"), "true");
  assert.equal(await page.getByText("到货通知", { exact: true }).count(), 0);
  assert.equal(await page.getByText("体积变化", { exact: true }).count(), 0);
  assert.ok(await page.getByText("收到微信、企业微信等应用的新消息时，显示提醒弹窗。", { exact: true }).isVisible());
  await messages.click();
  await page.getByRole("button", { name: "退出 MAC UI", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "继续编辑", exact: true }).click();
  assert.equal(await messages.getAttribute("aria-checked"), "false");
  assert.equal(await page.evaluate(() => window.exitCalls.length), 0);
  await page.getByRole("button", { name: "保存", exact: true }).click();
  assert.equal(await page.evaluate(() => window.lastSaved.byWidget["@macui/flyouts"].showNotifications), false);
  await page.reload();
  await page.locator("#splashscreen").waitFor({ state: "hidden" });
  assert.equal(await messages.getAttribute("aria-checked"), "false");
  await messages.click();
  await page.getByRole("button", { name: "退出 MAC UI", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "放弃更改并退出", exact: true }).click();
  await page.waitForFunction(() => window.exitCalls.length === 1);
  assert.equal(await messages.getAttribute("aria-checked"), "false");
  assert.equal(await page.evaluate(() => window.exitCalls[0].code), 0);
  await page.getByRole("button", { name: "退出 MAC UI", exact: true }).click();
  await page.waitForFunction(() => window.exitCalls.length === 2);
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.waitForFunction(() => window.lastFrost?.rects?.length === 1);
  assert.deepEqual(await page.evaluate(() => window.lastFrost.rects[0]), [0, 0, 1000, 740, 39]);
  assert.equal(await page.locator("html").getAttribute("data-native-frosted"), "true");
  await page.screenshot({ path: path.join(output, "notifications-glass-1000.png"), animations: "disabled" });
  await navigate("/appearance");
  const appearanceMain = page.locator("main");
  const appearanceModes = [
    ["浅色", "light"],
    ["深色", "dark"],
    ["自动", "auto"],
  ];
  for (const [label, mode] of appearanceModes) {
    const modeButton = appearanceMain.locator(`button[aria-label="${label}"]`);
    assert.equal(await modeButton.count(), 1, `${label} appearance preview button`);
    await modeButton.waitFor({ state: "visible" });
    if (mode === "auto") await page.emulateMedia({ colorScheme: "dark" });
    await modeButton.click();
    await page.waitForFunction((expected) =>
      window.lastSaved?.byWidget?.["@macui/settings"]?.appearanceMode === expected,
      mode,
    );
    const resolvedMode = mode === "auto" ? "dark" : mode;
    await page.waitForFunction((expected) => document.documentElement.dataset.colorScheme === expected, resolvedMode);
    assert.equal(await modeButton.getAttribute("aria-pressed"), "true", mode);
    assert.equal(await page.getByRole("button", { name: "保存", exact: true }).count(), 0, "mode changes save immediately");
    if (mode === "dark") {
      await page.screenshot({ path: path.join(output, "appearance-dark.png"), animations: "disabled" });
    }
  }
  assert.equal(await page.evaluate(() => window.matchMedia("(prefers-color-scheme: dark)").matches), true);
  await page.screenshot({ path: path.join(output, "appearance-auto-dark.png"), animations: "disabled" });
  await page.emulateMedia({ colorScheme: "light" });
  assert.equal(await page.evaluate(() => window.matchMedia("(prefers-color-scheme: dark)").matches), false);
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === "light");
  await page.screenshot({ path: path.join(output, "appearance-auto-light.png"), animations: "disabled" });
  await navigate("/");
  await page.screenshot({ path: path.join(output, "home-auto-light.png"), animations: "disabled" });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForFunction(() => document.documentElement.dataset.colorScheme === "dark");
  await page.screenshot({ path: path.join(output, "home-auto-dark.png"), animations: "disabled" });
  await navigate("/dock");
  await page.screenshot({ path: path.join(output, "dock-auto-dark.png"), animations: "disabled" });
  await navigate("/appearance");
  const contrast = appearanceMain.getByRole("switch", { name: "增强对比", exact: true });
  assert.equal(await contrast.getAttribute("aria-checked"), "false");
  await contrast.click();
  await page.waitForFunction(() => window.lastSaved?.byWidget?.["@macui/settings"]?.colorScheme === "dark");
  assert.equal(await contrast.getAttribute("aria-checked"), "true");
  assert.equal(await page.getByRole("button", { name: "保存", exact: true }).count(), 0);
  await contrast.click();
  await page.waitForFunction(() => window.lastSaved?.byWidget?.["@macui/settings"]?.colorScheme === "light");
  assert.equal(await contrast.getAttribute("aria-checked"), "false");
  assert.equal(await page.getByRole("button", { name: "保存", exact: true }).count(), 0);
  await page.keyboard.press("Control+k");
  const searchInput = page.getByRole("dialog").getByRole("textbox");
  await page.waitForFunction(() => document.activeElement?.matches('[role="dialog"] input'));
  await searchInput.fill("Twm -");
  assert.equal(await page.locator("#settings-search-results a").count(), 0);
  await searchInput.fill("灵动岛");
  await page.locator('#settings-search-results a[href*="section=dynamic-island"]').first().waitFor();
  await searchInput.fill("通知");
  const firstResult = page.locator("#settings-search-results a").first();
  assert.ok((await firstResult.getAttribute("href")).includes("/notifications"));
  await page.keyboard.press("ArrowDown");
  assert.ok(await firstResult.evaluate((link) => link === document.activeElement));
  await page.keyboard.press("Enter");
  await page.waitForURL((url) => url.hash.startsWith("#/notifications"));
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.locator("main").evaluate((main) => { main.scrollTop = 0; });
    await page.keyboard.press("Control+k");
    await searchInput.fill("Dock 透明度");
    await page.locator('#settings-search-results a[href*="section=material"]').first().click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    const inView = await page.locator("#glass-dockTransparency").evaluate((slider) => {
      const bounds = slider.getBoundingClientRect();
      const main = slider.closest("main").getBoundingClientRect();
      return bounds.top >= main.top && bounds.bottom <= main.bottom;
    });
    assert.ok(inView, "repeating the same search returns to the slider");
  }
  for (
    const [route, expected] of [
      ["/general", "/system?section=general"],
      ["/shortcuts", "/windows?section=shortcuts"],
      ["/monitors", "/system"],
      ["/specific_apps", "/system"],
      ["/developer", "/system?section=developer"],
      ["/widget?id=%40macui%2Fwindow-manager", "/windows"],
      ["/toolbar?section=flyouts", "/notifications"],
    ]
  ) {
    await navigate(route);
    assert.ok(page.url().endsWith("#" + expected), route);
    const [targetRoute, query] = expected.split("?");
    const targetSection = query ? new URLSearchParams(query).get("section") : undefined;
    await assertSectionStack(targetRoute, targetSection);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await navigate("/");
  assert.equal(await page.locator("main > div").evaluate((el) => getComputedStyle(el).animationName), "none");
  assert.deepEqual(errors, []);
  console.log(
    "PASS settings navigation, responsive page sizing, legacy routes, drafts/save/revert, save failure, Dock preview, appearance modes, keyboard search, reduced motion and no runtime exceptions.",
  );
} finally {
  await browser.close();
}
