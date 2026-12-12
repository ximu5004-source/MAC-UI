import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MACUI_PLAYWRIGHT_MODULE || "playwright");
const { outputFiles } = await build({
  entryPoints: ["src/ui/svelte/weg/magnification.ts"],
  bundle: true, write: false, format: "iife", globalName: "motion",
});
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({viewport: {width: 960, height: 720}});
  const items = ["launcher", "app", "app", "folder", "app", "app", "trash"];
  await page.setContent('<div id="root"><div class="taskbar horizontal bottom"><div class="weg-items-container">' +
    '<div class="weg-items"><div class="weg-items-center">' + items.map((name, i) =>
      '<div class="weg-item-drag-container"><div class="weg-item-overlay">' +
      '<button class="weg-item" id="btn' + i + '">' +
      (name === "trash" ? '<canvas class="weg-item-canvas"></canvas>' : '<div class="weg-item-icon"></div>') +
      '</button></div></div>').join("") + '</div></div></div></div></div>');
  await page.addStyleTag({ path: "dist/svelte/weg/index.css" });
  await page.addStyleTag({content: `
    :root { --config-item-size: 44px; --config-space-between-items: 8px; --config-margin: 12px; --config-padding: 8px; }
    .weg-item-overlay {position: relative;}
    .weg-item {display:flex;width:44px;height:44px;padding:0;}
    .weg-item-canvas {width:44px;height:44px;}
    .weg-separator {position:relative;width:1px;height:44px;}
    .vertical .weg-separator {width:44px;height:1px;}
  `});
  await page.addScriptTag({content:outputFiles[0].text});
  await page.evaluate(() => window.motion.attachDockMagnification(document.querySelector(".taskbar")));
  const rects = () => page.locator(".weg-item").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
  const rest = async () => { await page.mouse.move(3, 3); await page.waitForTimeout(250); };
  for (const side of ["bottom", "top", "right", "left"]) {
    const horizontal = ["top", "bottom"].includes(side);
    await page.evaluate(cls => document.querySelector(".taskbar").className = cls,
      "taskbar " + (horizontal ? "horizontal " : "vertical ") + side);
    await rest();
    const flat = await rects();
    for (const i of [0,3,6]) {
      const icon = flat[i];
      assert.equal(icon.width,44);
      await page.mouse.move(icon.x + 22, icon.y + 22);
      await page.waitForTimeout(220);
      const enlarged = await rects();
      assert.ok(enlarged[i].width > 62, side + " " + items[i] + " width " + enlarged[i].width);
      assert.ok(enlarged[i === 6 ? 5 : i+1].width > 50);
      const start = horizontal ? "left" : "top", end = horizontal ? "right" : "bottom";
      assert.ok(enlarged[0][start] >= flat[0][start] - 0.1, "Launchpad must stay on the dock");
      assert.ok(enlarged.at(-1)[end] <= flat.at(-1)[end] + 0.1, "Trash must stay on the dock");
      for (let j = 1; j < items.length; j++) {
        assert.ok(horizontal ? enlarged[j].left >= enlarged[j-1].right : enlarged[j].top >= enlarged[j-1].bottom);
      }
      assert.ok(await page.evaluate(({x,y}) => !!document.elementFromPoint(x,y)?.closest(".weg-item"),
        {x: enlarged[i].left + 4, y: enlarged[i].top + 4}), "magnified area must stay clickable");
    }
    await rest();
    assert.equal((await rects())[6].width,44);
    await page.locator("#btn3").evaluate(node => {
      const divider = document.createElement("div");
      divider.className = "weg-separator visible";
      node.closest(".weg-item-drag-container").after(divider);
    });
    const divider = page.locator(".weg-separator");
    const line = await divider.boundingBox();
    await page.locator("#btn3").hover();
    await page.waitForTimeout(220);
    assert.ok((await rects())[3].width > 44);
    await page.mouse.move(line.x + line.width / 2, line.y + line.height / 2);
    await page.waitForTimeout(250);
    assert.ok((await rects()).every(box => box.width === 44), "no magnification on " + side + " divider");
    await divider.evaluate(node => node.remove());
    await rest();
  }
  await page.locator("#btn1").evaluate(node => node.classList.add("launching"));
  const getAnimation = () => page.locator("#btn1").evaluate(node => getComputedStyle(node).animationName);
  assert.match(await getAnimation(), /dock-launch/);
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator("#btn0").hover();
  await page.waitForTimeout(200);
  assert.equal((await rects())[0].width,44);
  assert.equal(await getAnimation(),"none");
  const ux = await build({
    entryPoints: ["src/ui/vanilla/entry-point/UxImprovements.ts"],
    bundle: true, write: false, format: "iife",
  });
  await page.evaluate(() => {
    window.__MACUI_WIDGET_INSTANCE = { isReady: true };
    window.tooltipUpdates = [];
    window.__TAURI_INTERNALS__ = { invoke: async (cmd, {payload}) => {
      if (cmd === "trigger_widget" && payload.id === "@macui/tooltip") {
        window.tooltipUpdates.push(payload.customArgs.show);
      }
    } };
    const folder = document.querySelector("#btn3");
    folder.dataset.tooltip = "Folder";
    folder.dataset.dismissTooltipOnClick = "";
  });
  await page.addScriptTag({content: ux.outputFiles[0].text});
  await page.locator("#btn3").hover();
  await page.waitForFunction(() => window.tooltipUpdates.includes(true));
  await page.locator("#btn3").click();
  assert.deepEqual(await page.evaluate(() => window.tooltipUpdates), [true, false]);
  await rest();
  await page.locator("#btn3").click();
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => window.tooltipUpdates), [true, false]);
  console.log("PASS Dock edges, canvas and plugin magnification, adjacent spacing, hit tests, return, launch and reduced motion.");
} finally {
  await browser.close();
}
