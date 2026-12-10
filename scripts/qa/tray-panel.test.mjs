import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MACUI_PLAYWRIGHT_MODULE || "playwright");
const dist = path.resolve("dist");
const mock = await fs.readFile("scripts/qa/mac-panels-mock.js", "utf8");
const shared = (await fs.readFile("src/static/themes/default/shared/index.scss", "utf8"))
  .replace(/^\s*\/\/.*$/gm, "").replace(/^@import.*$/gm, "");
const theme = await fs.readFile("src/static/themes/default/styles/tray-menu.scss", "utf8");
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  for (const scale of [1, 1.25, 2]) {
    const page = await browser.newPage({ viewport: { width: 400, height: 240 }, deviceScaleFactor: scale });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== "http://tray.localhost") return route.abort();
      if (url.pathname.endsWith("index.html")) {
        return route.fulfill({
          contentType: "text/html; charset=utf-8",
          body: `<html lang="zh-CN"><head><style>${shared}</style><link rel="stylesheet" href="./index.css"></head>
        <body><div id="fixture-status" style="display:none"></div><div id="root"></div><script>${mock}</script><script type="module" src="./index.js"></script></body></html>`,
        });
      }
      if (url.pathname.startsWith("/fixture-icon/")) {
        return route.fulfill({
          contentType: "image/svg+xml",
          body:
            '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="10" fill="#175cd3"/></svg>',
        });
      }
      const file = path.resolve(dist, "." + url.pathname);
      if (!file.startsWith(dist + path.sep)) return route.abort();
      try {
        const body = await fs.readFile(file);
        return route.fulfill({
          body,
          contentType: {
            ".js": "text/javascript",
            ".css": "text/css",
            ".yml": "text/plain",
            ".svg": "image/svg+xml",
          }[path.extname(file)] || "application/octet-stream",
        });
      } catch {
        return route.fulfill({ status: 404, body: "" });
      }
    });
    await page.goto("http://tray.localhost/svelte/system-tray/index.html");
    await page.locator(".system-tray-item").first().waitFor();
    assert.equal(await page.locator(".system-tray-item").count(), 13);
    assert.equal(await page.locator(".tray-header, .tray-refresh, .tray-count").count(), 0);
    const gap = await page.locator(".system-tray").evaluate((el) =>
      el.querySelector(".system-tray-item").getBoundingClientRect().top - el.getBoundingClientRect().top
    );
    assert.ok(gap < 25, `Tray has compact top padding (${gap}px)`);
    await page.addStyleTag({ content: theme });
    for (const width of [300, 360]) {
      await page.locator("#root").evaluate(
        (root, width) => root.style.setProperty("--tray-width", `${width}px`),
        width,
      );
      const tile = page.locator(".system-tray-item").nth(1);
      await tile.hover();
      await tile.focus();
      const geometry = await page.locator(".system-tray-item").evaluateAll((tiles) =>
        tiles.map((tile) => {
          const button = tile.getBoundingClientRect();
          const box = tile.querySelector(".system-tray-item-icon-box").getBoundingClientRect();
          const icon = tile.querySelector(".system-tray-item-icon").getBoundingClientRect();
          const offset = (rect) => ({
            x: rect.x + rect.width / 2 - button.x - button.width / 2,
            y: rect.y + rect.height / 2 - button.y - button.height / 2,
          });
          return {
            width: button.width,
            height: button.height,
            iconWidth: icon.width,
            iconHeight: icon.height,
            boxOffset: offset(box),
            iconOffset: offset(icon),
          };
        })
      );
      for (const tile of geometry) {
        assert.equal(tile.width, 44);
        assert.equal(tile.height, 44);
        assert.equal(tile.iconWidth, 20);
        assert.equal(tile.iconHeight, 20);
        for (const offset of [tile.boxOffset, tile.iconOffset]) {
          assert.ok(
            Math.abs(offset.x) <= .5 && Math.abs(offset.y) <= .5,
            `Centered tray at ${scale}x and ${width}px: ${JSON.stringify(tile)}`,
          );
        }
      }
    }
    const tool = page.locator(".tray-tile").filter({ has: page.getByRole("button", { name: "后台应用 1", exact: true }) });
    await tool.hover();
    await tool.getByRole("button", { name: "将 后台应用 1 固定到顶栏" }).click();
    await tool.getByRole("button", { name: "从顶栏移除 后台应用 1" }).waitFor();
    await page.goto("http://tray.localhost/svelte/fancy-toolbar/index.html");
    const toolbarApps = page.locator(".communication-tray-app");
    await toolbarApps.nth(1).waitFor({ timeout: 5000 });
    assert.equal(await toolbarApps.count(), 2);
    assert.match(await toolbarApps.nth(1).getAttribute("aria-label"), /后台应用 1/);
    await page.evaluate(() => {
      window.toolbarActions = [];
      const invoke = window.__TAURI_INTERNALS__.invoke;
      window.__TAURI_INTERNALS__.invoke = (command, args) => {
        if (["open_system_tray_app", "send_system_tray_icon_action"].includes(command)) {
          window.toolbarActions.push([command, args]);
        }
        if (command === "open_system_tray_app" && window.rejectToolbarOpen) {
          return Promise.reject("The tray owner exited");
        }
        return invoke(command, args);
      };
    });
    await toolbarApps.first().click();
    await toolbarApps.nth(1).dblclick();
    await toolbarApps.nth(1).press("Enter");
    await toolbarApps.nth(1).click({ button: "right" });
    assert.deepEqual(await page.evaluate(() => window.toolbarActions), [
      ["open_system_tray_app", { id: { Guid: "fixture-0" } }],
      ["open_system_tray_app", { id: { Guid: "fixture-1" } }],
      ["open_system_tray_app", { id: { Guid: "fixture-1" } }],
      ["send_system_tray_icon_action", { id: { Guid: "fixture-1" }, action: "RightClick" }],
    ]);
    await page.evaluate(() => window.emitFixtureEvent("communication-notifications::changed", [{
      id: "new-toolbar-message", app: "WeChat", source: "Balloon", trayId: { Guid: "fixture-0" }, date: Date.now(),
      iconPath: null, title: "Test", body: "Test",
    }]));
    const toolbarGlyph = page.locator(".communication-tray-app.needs-attention .tray-glyph");
    await toolbarGlyph.waitFor();
    async function checkBlink(locator) {
      assert.deepEqual(await locator.evaluate(el => {
        const animation = el.getAnimations()[0];
        animation.pause();
        const opacity = [0, 0.35, 0.55, 0.85].map(phase => {
          animation.currentTime = Number(animation.effect.getTiming().duration) * phase;
          return Math.round(Number(getComputedStyle(el).opacity) * 100) / 100;
        });
        return [getComputedStyle(el).animationTimingFunction, ...opacity];
      }), ["linear", 1, 0.5, 0, 0.5]);
    }
    await checkBlink(toolbarGlyph);
    await page.evaluate(() => { window.rejectToolbarOpen = true; });
    await toolbarApps.first().click();
    assert.equal(await toolbarGlyph.count(), 1, "a failed open keeps the notification");
    await page.evaluate(() => { window.rejectToolbarOpen = false; });
    await toolbarApps.first().press("Space");
    await toolbarGlyph.waitFor({ state: "detached" });
    await page.goto("http://tray.localhost/svelte/system-tray/index.html");
    await tool.hover();
    await tool.getByRole("button", { name: "从顶栏移除 后台应用 1" }).click();
    await tool.getByRole("button", { name: "将 后台应用 1 固定到顶栏" }).waitFor();
    await tool.locator(".system-tray-item").click({ button: "right" });
    const forwarded = await page.locator("#fixture-status").textContent();
    assert.match(forwarded, /send_system_tray_icon_action/);
    assert.match(forwarded, /"id":\{"Guid":"fixture-1"\}/);
    assert.match(forwarded, /RightClick/);
    const wechat = page.locator(".system-tray-item").first();
    assert.equal(await wechat.getAttribute("aria-label"), "微信");
    await page.evaluate(() => window.emitFixtureEvent("communication-notifications::changed", [{
      id: "new-message", app: "WeChat", source: "Balloon", trayId: { Guid: "fixture-0" }, date: Date.now(),
      iconPath: null, title: "Test", body: "Test",
    }]));
    const glyph = page.locator(".system-tray-item.needs-attention .system-tray-item-icon-box");
    await glyph.waitFor();
    await checkBlink(glyph);
    assert.equal(await wechat.evaluate(el => getComputedStyle(el).animationName), "none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await glyph.evaluate(el => getComputedStyle(el).animationName), "none");
    await wechat.click();
    await glyph.waitFor({ state: "detached" });
    await page.evaluate(() => {
      window.trayRefreshes = 0;
      const invoke = window.__TAURI_INTERNALS__.invoke;
      window.__TAURI_INTERNALS__.invoke = (command, args) => {
        if (command === "get_system_tray_icons") window.trayRefreshes++;
        return invoke(command, args);
      };
    });
    await page.keyboard.press("F5");
    await page.waitForFunction(() => window.trayRefreshes === 1);
    assert.deepEqual(errors, []);
    if (process.env.MACUI_QA_OUTPUT) {
      await fs.mkdir(process.env.MACUI_QA_OUTPUT, { recursive: true });
      await page.screenshot({ path: path.join(process.env.MACUI_QA_OUTPUT, `tray-centered-${scale}.png`) });
    }
    await page.close();
  }
  console.log(
    "PASS 100/125/200% scaling, tray geometry and pin persistence, toolbar app activation by mouse and keyboard, double-click deduplication, native context menus, notification animation and acknowledgement after successful open.",
  );
} finally {
  await browser.close();
}
