import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MACUI_PLAYWRIGHT_MODULE || "playwright");
const dist = path.resolve("dist");
const mock = await fs.readFile("scripts/qa/mac-panels-mock.js", "utf8");
const theme = process.env.MACUI_QA_THEME_CSS ? await fs.readFile(process.env.MACUI_QA_THEME_CSS, "utf8") : "";
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 780, height: 400 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("http://island.localhost/**", async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("index.html")) return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: `<html><head><link rel="stylesheet" href="./index.css"><style>${theme}</style></head><body><div hidden id="fixture-status"></div><div id="root"></div><script>${mock}</script><script type="module" src="./index.js"></script></body></html>`,
    });
    if (pathname.startsWith("/fixture-icon/")) return route.fulfill({
      contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect fill="#416859" width="40" height="40"/></svg>',
    });
    const file = path.resolve(dist, "." + pathname);
    if (!file.startsWith(dist + path.sep)) return route.abort();
    try { return await route.fulfill({ path: file }); } catch { return route.fulfill({ status: 404, body: "" }); }
  });
  const toolbar = "http://island.localhost/svelte/fancy-toolbar/index.html?island";
  const popup = "http://island.localhost/svelte/dynamic-island/index.html";
  await page.goto(toolbar);
  const pill = page.locator(".dynamic-island");
  const black = surface => surface.evaluate(el => {
    const css = getComputedStyle(el);
    return [css.backgroundColor, css.backgroundImage, css.backdropFilter];
  });
  await page.waitForFunction(() => document.querySelector(".dynamic-island")?.textContent.includes("Evening Light"));
  await pill.hover();
  assert.deepEqual(await black(pill), ["rgb(0, 0, 0)", "none", "none"]);
  assert.ok(await pill.locator("time").isVisible());
  assert.ok(await pill.locator(".date").isVisible());
  assert.equal(await page.locator('[data-plugin-id="@macui/tb-calendar-popup"]').count(), 0);
  await page.waitForTimeout(400);
  assert.doesNotMatch(await page.locator("#fixture-status").textContent(), /trigger_widget/);
  await pill.click();
  assert.match(await page.locator("#fixture-status").textContent(), /trigger_widget.*@macui\/dynamic-island/);
  const clickSource = JSON.parse((await page.locator("#fixture-status").textContent()).split("trigger_widget ")[1]).payload;
  await page.goto(popup);
  await page.locator(".track").getByText("Evening Light", { exact: true }).waitFor();
  await page.evaluate(args => window.openIslandFixture(args), clickSource);
  const dialog = page.getByRole("dialog");
  for (const colorScheme of ["light","dark"]) {
    await page.emulateMedia({ colorScheme });
    assert.deepEqual(await black(dialog), ["rgb(0, 0, 0)", "none", "none"]);
    assert.equal(await dialog.evaluate(el => getComputedStyle(el).color), "rgb(255, 255, 255)");
  }
  assert.equal(await page.locator(".mac-frosted-surface").count(), 0);
  await page.getByRole("button", { name: "下一首" }).click();
  assert.match(await page.locator("#fixture-status").textContent(), /media_next.*player/);
  await page.getByRole("button", { name: "番茄钟", exact: true }).click();
  const pomodoro = page.getByRole("region", {name: "番茄钟"});
  await pomodoro.getByRole("button", {name: "长休息"}).click();
  assert.equal(await pomodoro.getByRole("timer").getAttribute("aria-label"), "15:00");
  await pomodoro.getByRole("button", {name: "专注", exact: true}).click();
  await page.getByRole("combobox").selectOption({ label: "5 分钟" });
  await page.getByRole("button", { name: "开始" }).click();
  await pomodoro.getByText("专注中").waitFor();
  assert.equal(await pomodoro.getByRole("button", {name: "短休息"}).isDisabled(), true);
  await page.emulateMedia({reducedMotion:"reduce"});
  assert.equal(await pomodoro.locator(".signal i").first().evaluate(el => getComputedStyle(el).animationName), "none");
  await page.emulateMedia({reducedMotion:"no-preference"});
  assert.notEqual(await pomodoro.locator(".signal i").first().evaluate(el => getComputedStyle(el).animationName), "none");
  await pomodoro.getByRole("button", { name: "暂停" }).click();
  await page.getByRole("button", { name: "继续" }).waitFor();
  const paused = await pomodoro.getByRole("timer").getAttribute("aria-label");
  await page.goto(toolbar);
  await page.waitForFunction(text => document.querySelector(".dynamic-island")?.textContent.includes(text), paused);
  await page.goto(popup);
  await page.getByRole("button", { name: "继续" }).click();
  await pomodoro.getByRole("button", { name: "暂停" }).waitFor();
  if (process.env.MACUI_QA_OUTPUT) {
    await fs.mkdir(process.env.MACUI_QA_OUTPUT, { recursive: true });
    await page.locator(".island-panel").screenshot({ path: path.join(process.env.MACUI_QA_OUTPUT, "dynamic-island.png") });
  }
  async function expireTimer() {
    await page.evaluate(() => {
      const settings = JSON.parse(sessionStorage.getItem("fixture-settings"));
      settings.byWidget["@macui/dynamic-island"].focusTimer.end = Date.now() - 1000;
      sessionStorage.setItem("fixture-settings", JSON.stringify(settings));
      window.emitFixtureEvent("settings-changed", settings);
    });
  }
  await expireTimer();
  await pomodoro.getByText("专注完成").waitFor();
  await pomodoro.getByRole("button", {name:"开始短休息"}).click();
  await pomodoro.getByText("休息中").waitFor();
  assert.equal(await pomodoro.getAttribute("data-phase"), "shortBreak");
  await expireTimer();
  await pomodoro.getByRole("button", {name:"开始专注"}).click();
  await pomodoro.getByText("专注中").waitFor();
  await page.getByRole("button", { name: "结束" }).click();
  await page.getByRole("button", { name: "开始" }).waitFor();
  await page.keyboard.press("Escape");
  assert.match(await page.locator("#fixture-status").textContent(), /hide/);
  const panel = page.getByRole("dialog");
  await page.waitForTimeout(250);
  assert.match(await panel.evaluate(el => getComputedStyle(el).clipPath), /round 99px/, "closing clips to the capsule");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await panel.evaluate(el => getComputedStyle(el).transform), "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    const settings = JSON.parse(sessionStorage.getItem("fixture-settings"));
    Object.assign(settings.byWidget["@macui/dynamic-island"], { openOnHover: true, hoverDelayMs: 250, motionSpeed: "fast", springMotion: false });
    sessionStorage.setItem("fixture-settings", JSON.stringify(settings));
  });
  await page.mouse.move(730, 380);
  await page.goto(toolbar);
  await pill.hover();
  await page.mouse.move(730, 380);
  await page.waitForTimeout(350);
  assert.doesNotMatch(await page.locator("#fixture-status").textContent(), /trigger_widget/, "crossing the capsule cancels hover");
  await pill.hover();
  await page.waitForFunction(() => document.getElementById("fixture-status").textContent.includes("hoverAnchor"));
  const hover = JSON.parse((await page.locator("#fixture-status").textContent()).split("trigger_widget ")[1]).payload;
  assert.ok(hover.customArgs.hoverAnchor.right > hover.customArgs.hoverAnchor.left);
  assert.equal(hover.customArgs.__macuiPopupToggleSource, undefined);
  await page.goto(popup);
  await page.getByRole("button", { name: "番茄钟", exact: true }).waitFor();
  await page.evaluate(args => window.openIslandFixture(args), hover);
  const prepared = await page.evaluate(() => window.islandFixturePlacement);
  const capBounds = await page.locator(".island-cap").boundingBox();
  const origin = hover.customArgs.islandOrigin;
  assert.equal(prepared.desiredPosition.y, origin.capsule.top);
  assert.ok(Math.abs(prepared.desiredPosition.x + capBounds.x * origin.scale - origin.capsule.left) <= 1);
  assert.ok(Math.abs(capBounds.width * origin.scale - (origin.capsule.right - origin.capsule.left)) <= 1);
  assert.equal(await page.evaluate(() => window.islandFixtureFocused), false);
  assert.equal(await panel.evaluate(el => getComputedStyle(el).getPropertyValue("--open-time").trim()), "190ms");
  await panel.hover();
  await page.evaluate(() => window.emitFixtureEvent("global-mouse-move", [900, 800]));
  await page.waitForTimeout(1300);
  assert.equal(await page.evaluate(() => document.documentElement.hasAttribute("data-widget-hidden")), false);
  await page.mouse.move(730, 380);
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-widget-hidden"));
  await page.evaluate(() => window.openIslandFixture({alignY:"End"}));
  await page.waitForFunction(() => document.querySelector(".island-panel").classList.contains("from-bottom"));
  assert.equal(await page.evaluate(() => window.islandFixtureFocused), true);
  await page.getByRole("button", { name: "日历", exact: true }).click();
  await page.getByRole("button", { name: "下个月" }).click();
  await page.locator(".calendar-cell:not(.calendar-cell-off-month)").nth(9).click();
  await page.getByRole("button", { name: "设为倒数日" }).click();
  await page.getByRole("button", { name: "清除倒数日" }).waitFor();
  const countdown = await page.locator(".countdown strong").textContent();
  assert.match(countdown, /还有 \d+ 天/);
  await page.evaluate(args => window.openIslandFixture(args), clickSource);
  if (process.env.MACUI_QA_OUTPUT) await dialog.screenshot({path:path.join(process.env.MACUI_QA_OUTPUT,"calendar.png")});
  await page.getByRole("button", {name:"性能"}).click();
  await page.getByText("25%", {exact:true}).waitFor();
  await page.getByText("63%", {exact:true}).waitFor();
  const dashboard = page.locator(".dashboard");
  await dashboard.getByText("38%", {exact:true}).waitFor();
  await dashboard.getByText("2 MiB/s", {exact:true}).waitFor();
  await dashboard.getByText("8 KiB/s", {exact:true}).waitFor();
  assert.equal(await dashboard.locator("section svg path.trace").count(),5);
  await page.waitForFunction(() => document.querySelector(".dashboard path.trace")?.getAttribute("d")?.includes(" L"));
  await page.evaluate(() => window.emitFixtureEvent("system::cores-changed", [{usage:60}]));
  await page.getByText("60%", {exact:true}).waitFor();
  if (process.env.MACUI_QA_OUTPUT) {
    for (const n of [1, 4, 2, 6, 3]) {
      await page.evaluate(n => {
        window.fixtureGpu = 21 + n * 4;
        window.emitFixtureEvent("system::cores-changed", [{ brand: "Fixture CPU", usage: 28 + n * 5 }]);
        window.emitFixtureEvent("system::network-changed", [{ name: "Fixture", received: (n + 1) * 2 ** 19, transmitted: n * 2 ** 18 }]);
      }, n);
      await page.waitForTimeout(1050);
    }
    await dialog.screenshot({path:path.join(process.env.MACUI_QA_OUTPUT,"performance.png")});
  }
  await page.evaluate(() => { window.fixtureGpu = null; });
  await dashboard.getByText("驱动未提供可用读数").waitFor();
  await page.evaluate(() => document.documentElement.setAttribute("data-widget-hidden", ""));
  const readsWhenHidden = await page.evaluate(() => window.fixtureGpuReads);
  await page.waitForTimeout(1250);
  assert.equal(await page.evaluate(() => window.fixtureGpuReads), readsWhenHidden);
  await page.reload();
  await page.getByRole("button", { name: "日历", exact: true }).click();
  assert.equal(await page.locator(".countdown strong").textContent(), countdown);
  await page.getByRole("button", { name: "清除倒数日" }).click();
  await page.getByRole("button", { name: "清除倒数日" }).waitFor({ state: "detached" });
  await page.goto(toolbar + "&empty");
  await page.waitForFunction(() => /\d{1,2}:\d{2}/.test(document.querySelector(".dynamic-island")?.textContent));
  await page.evaluate(() => {
    const settings = JSON.parse(sessionStorage.getItem("fixture-settings"));
    settings.byWidget["@macui/dynamic-island"].idleDisplay = "name";
    sessionStorage.setItem("fixture-settings", JSON.stringify(settings));
  });
  await page.reload();
  await pill.getByText("灵动岛", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS solid island, live capsule anchor, date and time, calendar navigation, countdown persistence, live system readings, media, timer, click/hover, focus and reduced motion.");
} finally { await browser.close(); }
