import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.MACUI_PLAYWRIGHT_MODULE || "playwright");
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const entryPoint = path.join(root, "libs/core/src/state/widget/color_scheme.ts");
const handlerMock = `
  export const MacUiCommand = { StateGetSettings: "state_get_settings" };
  export const MacUiEvent = { StateSettingsChanged: "settings-changed" };
  export const invoke = (...args) => globalThis.__widgetAppearanceMock.invoke(...args);
  export const subscribe = (...args) => globalThis.__widgetAppearanceMock.subscribe(...args);
`;
const { outputFiles } = await build({
  entryPoints: [entryPoint],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "WidgetAppearanceTest",
  platform: "browser",
  target: "es2020",
  plugins: [{
    name: "widget-appearance-handler-mock",
    setup(build) {
      build.onResolve({ filter: /^\.\.\/\.\.\/handlers\/mod\.ts$/ }, () => ({
        path: "handlers-mock",
        namespace: "widget-appearance-test",
      }));
      build.onLoad({ filter: /.*/, namespace: "widget-appearance-test" }, () => ({
        contents: handlerMock,
        loader: "ts",
      }));
    },
  }],
});

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const createPage = async () => {
    const page = await browser.newPage({ viewport: { width: 960, height: 640 } });
    await page.setContent("<!doctype html><html><head></head><body></body></html>");
    await page.evaluate(() => {
      window.__widgetAppearanceMock = {
        calls: [],
        listener: null,
        fetchResolver: null,
        subscribe(event, callback) {
          this.calls.push({ kind: "subscribe", event });
          this.listener = callback;
          return Promise.resolve(() => {});
        },
        invoke(command, args) {
          this.calls.push({ kind: "invoke", command, args });
          return new Promise((resolve) => { this.fetchResolver = resolve; });
        },
        emit(settings) {
          this.listener?.({ event: "settings-changed", payload: settings });
        },
        resolveFetch(settings) {
          if (!this.fetchResolver) throw new Error("Settings fetch has not started");
          const resolve = this.fetchResolver;
          this.fetchResolver = null;
          resolve(settings);
        },
      };
      window.colorSchemeChanges = 0;
      window.addEventListener("macui-color-scheme-change", () => { window.colorSchemeChanges++; });
    });
    await page.addScriptTag({ content: outputFiles[0].text });
    await page.evaluate(() => {
      window.startColorScheme = () => {
        window.initializationDone = false;
        window.WidgetAppearanceTest.initializeColorScheme().then(() => { window.initializationDone = true; });
      };
    });
    return page;
  };
  const startAndWaitForFetch = async (page) => {
    await page.evaluate(() => window.startColorScheme());
    await page.waitForFunction(() =>
      window.__widgetAppearanceMock.calls.some((call) => call.kind === "invoke")
    );
  };
  const resolveFetch = async (page, settings) => {
    await page.evaluate((value) => window.__widgetAppearanceMock.resolveFetch(value), settings);
    await page.waitForFunction(() => window.initializationDone === true);
  };
  const emitSettings = (page, settings) => page.evaluate((value) => window.__widgetAppearanceMock.emit(value), settings);
  const readAppearance = (page) => page.evaluate(() => ({
    mode: document.documentElement.dataset.appearanceMode,
    scheme: document.documentElement.dataset.colorScheme,
    contrast: document.documentElement.dataset.glassContrast,
    styleScheme: document.documentElement.style.colorScheme,
    changeEvents: window.colorSchemeChanges,
  }));

  const defaults = await createPage();
  try {
    await startAndWaitForFetch(defaults);
    assert.deepEqual(
      await defaults.evaluate(() => window.__widgetAppearanceMock.calls.map(({ kind }) => kind)),
      ["subscribe", "invoke"],
      "settings event subscription starts before the initial settings fetch",
    );
    assert.deepEqual(await defaults.evaluate(() => window.__widgetAppearanceMock.calls[1]), {
      kind: "invoke",
      command: "state_get_settings",
      args: { path: null },
    });
    await resolveFetch(defaults, { byWidget: {} });
    assert.deepEqual(await readAppearance(defaults), {
      mode: "light",
      scheme: "light",
      contrast: "original",
      styleScheme: "light",
      changeEvents: 1,
    });
  } finally {
    await defaults.close();
  }

  const modes = await createPage();
  try {
    await startAndWaitForFetch(modes);
    await resolveFetch(modes, { byWidget: { "@macui/settings": { appearanceMode: "light", colorScheme: "light" } } });
    assert.deepEqual(await readAppearance(modes), {
      mode: "light",
      scheme: "light",
      contrast: "original",
      styleScheme: "light",
      changeEvents: 1,
    });

    await emitSettings(modes, { byWidget: { "@macui/settings": { appearanceMode: "dark", colorScheme: "light" } } });
    assert.deepEqual(await readAppearance(modes), {
      mode: "dark",
      scheme: "dark",
      contrast: "original",
      styleScheme: "dark",
      changeEvents: 2,
    });
    await modes.emulateMedia({ colorScheme: "light" });
    assert.equal((await readAppearance(modes)).scheme, "dark", "manual dark mode ignores OS theme changes");

    await emitSettings(modes, { byWidget: { "@macui/settings": { appearanceMode: "light", colorScheme: "dark" } } });
    assert.deepEqual(await readAppearance(modes), {
      mode: "light",
      scheme: "light",
      contrast: "enhanced",
      styleScheme: "light",
      changeEvents: 3,
    }, "glass contrast is independent from the selected appearance mode");

    await modes.emulateMedia({ colorScheme: "light" });
    await emitSettings(modes, { byWidget: { "@macui/settings": { appearanceMode: "auto", colorScheme: "dark" } } });
    assert.equal((await readAppearance(modes)).scheme, "light", "auto mode initially follows light media");
    assert.equal((await readAppearance(modes)).contrast, "enhanced");
    await modes.emulateMedia({ colorScheme: "dark" });
    await modes.waitForFunction(() => document.documentElement.dataset.colorScheme === "dark");
    assert.equal((await readAppearance(modes)).contrast, "enhanced", "media changes preserve the contrast choice");
    await modes.emulateMedia({ colorScheme: "light" });
    await modes.waitForFunction(() => document.documentElement.dataset.colorScheme === "light");
    assert.equal((await readAppearance(modes)).contrast, "enhanced");

    await emitSettings(modes, { byWidget: { "@macui/settings": { appearanceMode: "dark", colorScheme: "light" } } });
    await modes.emulateMedia({ colorScheme: "light" });
    assert.equal((await readAppearance(modes)).scheme, "dark", "switching back to manual mode stops auto updates");
    assert.equal((await readAppearance(modes)).contrast, "original");
    await emitSettings(modes, { byWidget: { "@macui/settings": { appearanceMode: "auto", colorScheme: "light" } } });
    await modes.waitForFunction(() => document.documentElement.dataset.colorScheme === "light");
    await modes.emulateMedia({ colorScheme: "dark" });
    await modes.waitForFunction(() => document.documentElement.dataset.colorScheme === "dark");
    assert.equal((await readAppearance(modes)).contrast, "original");
  } finally {
    await modes.close();
  }

  const startupRace = await createPage();
  try {
    await startAndWaitForFetch(startupRace);
    assert.deepEqual(
      await startupRace.evaluate(() => window.__widgetAppearanceMock.calls.map(({ kind }) => kind)),
      ["subscribe", "invoke"],
      "subscription is ready while the initial fetch is pending",
    );
    await emitSettings(startupRace, {
      byWidget: { "@macui/settings": { appearanceMode: "dark", colorScheme: "dark" } },
    });
    assert.equal((await readAppearance(startupRace)).scheme, "dark");
    assert.equal((await readAppearance(startupRace)).contrast, "enhanced");
    await resolveFetch(startupRace, { byWidget: { "@macui/settings": { appearanceMode: "light", colorScheme: "light" } } });
    assert.deepEqual(await readAppearance(startupRace), {
      mode: "dark",
      scheme: "dark",
      contrast: "enhanced",
      styleScheme: "dark",
      changeEvents: 1,
    }, "a stale initial fetch cannot overwrite a newer settings event");
  } finally {
    await startupRace.close();
  }

  console.log("PASS default light, manual dark, auto media changes, manual mode restoration, independent glass contrast, and subscribe-before-fetch race.");
} finally {
  await browser.close();
}
