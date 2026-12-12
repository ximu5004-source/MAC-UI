import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

// Stub only the OS window list. Exercise the same launch tracker used by Dock items.
const { outputFiles } = await build({
  entryPoints: ["src/ui/svelte/weg/state/launch.svelte.ts"],
  bundle: true, format: "esm", write: false,
  plugins: [{
    name: "windows-fixture",
    setup(builder) {
      builder.onResolve({filter: /^\.\/windows\.svelte\.ts$/}, () => ({path: "windows", namespace: "fixture"}));
      builder.onLoad({filter: /^windows$/, namespace: "fixture"}, () => ({
        contents: "export const interactables = { value: [{hwnd: 1}] }; export const getWindowsForItem = (_, all) => all;",
      }));
    },
  }],
});
const { launchMotion } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));

test("only a new window ends the bounce, after the current hop lands", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  launchMotion.start({id:"app"});
  launchMotion.observe("app", [{hwnd:1}]);
  t.mock.timers.tick(1000);
  assert.equal(launchMotion.has("app"),true);
  launchMotion.observe("app", [{hwnd:1},{hwnd:2}]);
  assert.equal(launchMotion.has("app"),true);
  t.mock.timers.tick(820);
  assert.equal(launchMotion.has("app"),false);
});

test("stale failures do not cancel a newer launch, and tray-only apps time out", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const previous = launchMotion.start({id:"app"});
  launchMotion.start({id:"app"});
  previous();
  assert.equal(launchMotion.has("app"),true);
  t.mock.timers.tick(6560);
  assert.equal(launchMotion.has("app"),false);
  const failed = launchMotion.start({id:"failed"});
  failed();
  assert.equal(launchMotion.has("failed"),false);
});
