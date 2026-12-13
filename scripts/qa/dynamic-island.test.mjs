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
  page.on("pageerror", error => { errors.push(error.message); console.error(error.message); });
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
  const islandMetadata = await fs.readFile("src/static/widgets/dynamic-island/metadata.yml", "utf8");
  assert.match(islandMetadata, /^lazy: false\s*$/m);
  async function preloadIsland() {
    await page.goto(popup);
    await page.waitForFunction(() => document.documentElement.hasAttribute("data-widget-ready"));
    assert.equal(await page.evaluate(() => document.documentElement.hasAttribute("data-widget-hidden")), true);
    assert.equal(await page.evaluate(() => window.islandFixturePlacement), undefined);
  }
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
  await pill.evaluate(node => {
    const {left,top} = node.getBoundingClientRect();
    window.dropFixtureFiles(["C:\\Fixture\\其他.png"],{x:(left+1)*devicePixelRatio,y:(top+1)*devicePixelRatio});
  });
  await page.waitForFunction(() => document.querySelector("#fixture-status").textContent.includes("shelfPaths"));
  const dropSource = JSON.parse((await page.locator("#fixture-status").textContent()).split("trigger_widget ")[1]).payload;
  assert.equal(dropSource.customArgs.__macuiPopupToggleSource, undefined);
  await preloadIsland();
  await page.locator(".track").getByText("Evening Light", { exact: true }).waitFor();
  await page.evaluate(args => window.openIslandFixture(args), clickSource);
  assert.equal(await page.evaluate(() => document.documentElement.hasAttribute("data-widget-hidden")), false);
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
  await preloadIsland();
  await page.evaluate(args => window.openIslandFixture(args), clickSource);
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
  await preloadIsland();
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
  await preloadIsland();
  await page.evaluate(args => window.openIslandFixture(args), clickSource);
  await page.getByRole("button", { name: "日历", exact: true }).click();
  assert.equal(await page.locator(".countdown strong").textContent(), countdown);
  await page.getByRole("button", { name: "清除倒数日" }).click();
  await page.getByRole("button", { name: "清除倒数日" }).waitFor({ state: "detached" });
  const click = name => page.getByRole("button", {name, exact: true}).click();
  const capture = async (node, name) => {
    if (process.env.MACUI_QA_OUTPUT) await node.screenshot({path:path.join(process.env.MACUI_QA_OUTPUT, name+".png")});
  };
  await click("剪贴板");
  await page.getByText("评审记录", {exact:true}).waitFor({ timeout: 5000 });
  await capture(dialog, "clipboard");
  const search = page.getByRole("searchbox");
  await search.fill("评审");
  await click("固定");
  await page.getByRole("button", {name:"取消固定"}).waitFor({timeout:5000});
  await page.getByText("评审记录", {exact:true}).click();
  assert.equal(await page.evaluate(() => window.lastFixtureFileCommand.args.id), "note");
  await search.fill("");
  await click("放入中转站");
  await page.evaluate(args => window.openIslandFixture(args), dropSource);
  await page.getByRole("button",{name:"全部复制（2）"}).waitFor();
  await page.evaluate(() => window.dropFixtureFiles(["C:\\Fixture\\其他.png", "C:\\Fixture\\设计方案.pdf"]));
  await click("全部复制（2）");
  assert.deepEqual(await page.evaluate(() => window.lastFixtureFileCommand.args.paths),["C:\\Fixture\\其他.png","C:\\Fixture\\设计方案.pdf"]);
  await capture(dialog,"shelf");
  await click("剪贴板");
  await click("清空");
  await click("清除未固定项");
  await page.getByRole("button",{name:"放入中转站"}).waitFor({state:"detached",timeout:5000});
  assert.equal(await page.getByText("评审记录",{exact:true}).count(),1);
  await preloadIsland();
  await page.evaluate(args => window.openIslandFixture(args), clickSource);
  await click("文件中转站");
  await click("全部复制（2）");
  await page.getByRole("button", {name:"移出中转站"}).first().click();
  await click("全部复制（1）");
  await page.setViewportSize({width:780,height:720});
  await page.goto("http://island.localhost/svelte/weg-preview/index.html?dark-wallpaper");
  const folder = page.locator("section.folder");
  const checkMaterial = async glass => {
    // Paint a test desktop behind the transparent popup, outside its layout.
    await page.evaluate(() => {
      if (document.getElementById("backdrop")) return;
      const desktop = document.createElement("div");
      desktop.id = "backdrop";
      desktop.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:-1;background:radial-gradient(ellipse at 46% 60%,#316353 0 20%,transparent 21%),linear-gradient(130deg,#101b2a 10%,#185064 34%,#0f2425 35% 60%,#486d74)";
      document.body.prepend(desktop);
    });
    await page.waitForTimeout(500);
    const expected = glass ? 1 : 0;
    await page.waitForFunction(n => window.fixtureFrostRects?.length === n, expected, {timeout:4000});
    const css = await folder.evaluate(node => {
      const style = getComputedStyle(node);
      return [style.backgroundColor, style.backgroundImage, style.backdropFilter, style.boxShadow, style.borderWidth];
    });
    if (glass) {
      assert.match(css[2],/blur\(18px\)/);
      assert.notEqual(css[0],"rgba(0, 0, 0, 0)");
      assert.ok(await folder.evaluate(node => node.classList.contains("mac-frosted-surface")));
      assert.equal(await folder.getAttribute("data-frosted-ink"), "white");
    } else {
      assert.deepEqual(css,["rgba(0, 0, 0, 0)","none","none","none","0px"]);
    }
  };
  await page.locator('.folder[data-view="fan"]').waitFor({timeout:5000});
  await checkMaterial(false);
  await folder.locator('img[src^="data:image/webp"]').waitFor({timeout:4000});
  await capture(folder, "folder-fan");
  assert.equal(await folder.locator("header").count(),0);
  assert.equal(await folder.locator(".file").count(),4);
  await page.evaluate(() => localStorage.setItem("macui.dock.view.c:\\fixture","grid"));
  await page.reload();
  await page.locator('.folder[data-view="grid"] .file').first().waitFor({ timeout:5000 });
  assert.equal(await folder.getAttribute("data-view"),"grid");
  await checkMaterial(true);
  await click("项目");
  await page.getByText("评审记录.txt").waitFor({timeout:5000});
  await click("返回上一级");
  await page.evaluate(() => localStorage.setItem("macui.dock.view.c:\\fixture","list"));
  await page.reload();
  await page.locator('.folder[data-view="list"]').waitFor({timeout:5000});
  await page.getByText("设计方案.pdf",{exact:true}).waitFor();
  await checkMaterial(true);
  await capture(folder, "folder-list");
  await click("设计方案.pdf");
  assert.equal(await page.evaluate(() => window.lastFixtureFileCommand.args.path), "C:\\Fixture\\设计方案.pdf");
  await page.evaluate(() => window.openIslandFixture({customArgs: {folderPath:"C:\\Fixture\\渲染图", position:"Bottom"}}));
  await folder.locator('.files[aria-label="88 项"]').waitFor({timeout:5000});
  await checkMaterial(true);
  const requested = await page.evaluate(() => window.fixtureThumbnailCalls.filter(file => file.includes("渲染图")).length);
  assert.ok(requested > 0 && requested < 48,"only visible rows should request thumbnails");
  assert.equal(await folder.getAttribute("data-view"),"grid");
  assert.equal(await folder.locator(".views, .filter, footer").count(),0);
  await page.setViewportSize({width:780,height:720});
  await page.emulateMedia({colorScheme:"dark"});
  await page.addStyleTag({ content: "body { background-color: white } .macui-std-popover { margin: 10px; }" });
  // Use full-sized shell artwork, not only the small SVG fallback in the QA icon pack.
  await folder.locator(".file .art img").evaluateAll(async images => {
    for (const img of images) {
      img.loading = "eager";
      img.src = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" rx="56" fill="#409ada"/><path d="M28 198 95 103 129 146 160 114 227 198" fill="#bcf4ed"/></svg>');
    }
    await Promise.all(images.map(img => img.decode()));
  });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor),"rgba(0, 0, 0, 0)");
  assert.equal(await folder.evaluate(node => getComputedStyle(node).margin),"0px");
  assert.ok(await folder.locator(".file").evaluateAll(nodes => nodes.length === 48 && nodes.every(node => {
    const art = node.querySelector(".art img").getBoundingClientRect();
    const name = node.querySelector(".name").getBoundingClientRect();
    return art.height === 46 && art.width === 46 && art.bottom + 6 <= name.top && name.height <= 32;
  })), "large file icons must stay above their labels");
  assert.ok(await folder.evaluate(node => node.querySelectorAll(".file .name")[19].getBoundingClientRect().bottom
    <= node.querySelector(".files").getBoundingClientRect().bottom), "the initial four rows should fit at normal height");
  await capture(folder,"folder-grid");
  await folder.locator(".files").evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.waitForFunction(() => document.querySelectorAll(".folder .file").length === 88);
  assert.equal(await folder.locator(".file").count(),88);
  await page.keyboard.press("Control+f");
  await page.getByRole("searchbox").fill("第80张");
  assert.equal(await folder.locator(".file").count(),1);
  await page.keyboard.press("Escape");
  await click("在资源管理器中打开");
  assert.equal(await page.evaluate(() => window.lastFixtureFileCommand.args.path), "C:\\Fixture\\渲染图");
  await page.evaluate(() => {
    localStorage.setItem("macui.dock.view.c:\\fixture", "fan");
    window.openIslandFixture({customArgs: {folderPath:"C:\\Fixture", position:"Bottom"}});
  });
  await page.locator('.folder[data-view="fan"]').waitFor({timeout:5000});
  await checkMaterial(false);
  const folderPath = "C:\\Fixture\\渲染图";
  const previewSelections = [
    { options: { sort: "modified", display: "folder", view: "list" }, view: "list", first: "冰晶效果测试长文件名_第88张.png" },
    { options: { sort: "name", display: "stack", view: "fan" }, view: "fan", first: "冰晶效果测试长文件名_第1张.png" },
    { options: { sort: "modified", display: "folder", view: "grid" }, view: "grid", first: "冰晶效果测试长文件名_第88张.png" },
    { options: { sort: "name", display: "stack", view: "auto" }, view: "grid", first: "冰晶效果测试长文件名_第1张.png" },
  ];
  for (const selection of previewSelections) {
    const storedOptions = await page.evaluate(async ({ path, options }) => {
      const stored = {
        sort: options.sort === "name" ? "modified" : "name",
        display: options.display === "folder" ? "stack" : "folder",
        view: options.view === "auto" ? "list" : "auto",
      };
      for (const [option, value] of Object.entries(stored)) {
        localStorage.setItem(`macui.dock.${option}.${path.toLowerCase()}`, value);
      }
      await window.openIslandFixture({
        customArgs: { folderPath: path, position: "Bottom", folderOptions: options },
      });
      return Object.fromEntries(Object.keys(stored).map(option => [
        option, localStorage.getItem(`macui.dock.${option}.${path.toLowerCase()}`),
      ]));
    }, { path: folderPath, options: selection.options });
    for (const option of ["sort", "display", "view"]) {
      assert.notEqual(storedOptions[option], selection.options[option], `${option} should disagree with localStorage`);
    }
    assert.deepEqual(await page.evaluate(() => window.islandFixturePlacement.customArgs.folderOptions), selection.options);
    await page.waitForFunction(({ view, first }) => {
      const panel = document.querySelector("section.folder");
      return panel?.getAttribute("data-view") === view
        && panel.querySelector(".file .name")?.textContent === first;
    }, { view: selection.view, first: selection.first }, { timeout: 5000 });
    assert.equal(await folder.getAttribute("data-view"), selection.view);
    assert.equal(await folder.locator(".files").getAttribute("aria-label"), "88 项");
  }
  const manualFan = { sort: "name", display: "stack", view: "fan" };
  for (const side of ["Left", "Right"]) {
    await page.evaluate(({ path, side, options }) => window.openIslandFixture({
      customArgs: { folderPath: path, position: side, folderOptions: options },
    }), { path: folderPath, side, options: manualFan });
    await page.waitForFunction(side => {
      const panel = document.querySelector("section.folder");
      return panel?.getAttribute("data-side") === side
        && panel.getAttribute("data-view") === "fan"
        && panel.querySelectorAll(".file:not(.explorer)").length >= 8;
    }, side, { timeout: 5000 });
    await folder.evaluate(node => Promise.all(node.getAnimations({ subtree: true }).map(animation => animation.finished)));
    const layout = await folder.evaluate(node => ({
      side: node.dataset.side,
      view: node.dataset.view,
      rows: [...node.querySelectorAll(".files > .file:not(.explorer)")].slice(0, 8).map(file => {
        const art = file.querySelector(".art").getBoundingClientRect();
        const name = file.querySelector(".name").getBoundingClientRect();
        return { artLeft: art.left, artRight: art.right, nameLeft: name.left, nameRight: name.right };
      }),
    }));
    assert.equal(layout.view, "fan");
    assert.equal(layout.side, side);
    assert.ok(layout.rows.length >= 4, `${side} fan should render several layers`);
    if (side === "Left") {
      assert.ok(layout.rows[0].artRight <= layout.rows[0].nameLeft, "Left fan icons sit to the left of their labels");
      assert.ok(layout.rows.slice(1, 5).every((row, i) => row.artLeft > layout.rows[i].artLeft),
        "Left fan layers move inward to the right");
    } else {
      assert.ok(layout.rows[0].nameRight <= layout.rows[0].artLeft, "Right fan icons sit to the right of their labels");
      assert.ok(layout.rows.slice(1, 5).every((row, i) => row.artLeft < layout.rows[i].artLeft),
        "Right fan layers move inward to the left");
    }
  }
  await page.evaluate(({ path, options }) => window.openIslandFixture({
    customArgs: { folderPath: path, position: "Bottom", folderOptions: options },
  }), { path: folderPath, options: manualFan });
  await page.waitForFunction(() => {
    const panel = document.querySelector("section.folder");
    return panel?.getAttribute("data-side") === "Bottom"
      && panel.getAttribute("data-view") === "fan"
      && panel.querySelectorAll(".file:not(.explorer)").length === 48;
  }, null, { timeout: 5000 });
  const fanFiles = folder.locator(".files");
  const fanBounds = await fanFiles.boundingBox();
  const visibleFan = () => fanFiles.evaluate(list => {
    const bounds = list.getBoundingClientRect();
    const rows = [...list.querySelectorAll(".file")].map(item => {
      const art = item.querySelector(".art").getBoundingClientRect();
      return { label: item.title, x: art.left, top: art.top - bounds.top, bottom: art.bottom - bounds.top };
    }).filter(item => item.bottom > 0 && item.top < bounds.height);
    return { rows, height: bounds.height, scrollbar: getComputedStyle(list).scrollbarWidth };
  });
  const checkFan = async () => {
    await page.waitForFunction(() => {
      const list = document.querySelector(".folder .files");
      return !list.getAnimations({ subtree: true }).some(animation => animation.playState === "running") &&
        Math.abs(list.scrollTop % list.querySelector(".file").offsetHeight) < 0.5;
    }, null, { timeout: 4000 });
    const { rows, height, scrollbar } = await visibleFan();
    assert.equal(scrollbar, "none");
    assert.ok(rows.length >= 5 && rows.every(row => row.top >= 0 && row.bottom <= height), "Every icon fits inside the fan");
    assert.ok(rows.slice(1).every((row, i) => row.x > rows[i].x), "Visible rows follow the curve");
    return rows;
  };
  const firstFan = await checkFan();
  assert.equal(firstFan[0].label, "冰晶效果测试长文件名_第1张.png");
  await capture(folder, "fan-start");
  await page.mouse.move(fanBounds.x + fanBounds.width / 2, fanBounds.y + fanBounds.height / 2);
  await page.mouse.wheel(0, -172);
  await page.waitForFunction(() => document.querySelector(".folder .files").scrollTop < -1);
  const scrolledFan = await checkFan();
  assert.notEqual(scrolledFan[0].label, firstFan[0].label);
  assert.deepEqual(scrolledFan.map(row => row.x), firstFan.map(row => row.x));
  await capture(folder, "fan-scrolled");
  for (let pass = 0; pass < 8; pass++) {
    if (await folder.locator(".file:not(.explorer)").count() === 88) break;
    await page.mouse.wheel(0, -1200);
    await page.waitForTimeout(100);
  }
  await page.waitForFunction(() => document.querySelectorAll(".folder .files .file:not(.explorer)").length === 88,
    null, { timeout: 5000 });
  assert.equal(await folder.locator('.file[aria-label="冰晶效果测试长文件名_第88张.png"]').count(), 1,
    "scrolling upward in a Bottom fan should load the last entry");
  await fanFiles.evaluate(list => { list.scrollTop = -list.scrollHeight; });
  await page.waitForFunction(() => {
    const list = document.querySelector(".folder .files");
    return Math.abs(list.scrollTop) + list.clientHeight >= list.scrollHeight - 1;
  }, null, { timeout: 4000 });
  const lastFan = await checkFan();
  assert.equal(lastFan.at(-2).label, "冰晶效果测试长文件名_第88张.png");
  await capture(folder, "fan-end");
  console.log("PASS clipboard, file shelf, folder fan/grid/list, navigation, search, scroll and persistence.");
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
