import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";
import { folderOptions } from "../../src/ui/svelte/weg/folderOptions.ts";

test("mapped folder submenus use native UUIDs and persist the selected action", async () => {
  const result = await build({
    entryPoints: ["src/ui/svelte/weg/generalMenu.ts"],
    bundle: true, format: "iife", globalName: "menu", write: false,
    external: ["@macui/lib", "./state/items.svelte.ts"],
  });
  const handlers = new Map();
  const prefs = new Map();
  const actions = [];
  const context = {
    crypto: { randomUUID },
    Event, window: new EventTarget(),
    localStorage: {
      getItem: key => prefs.get(key) ?? null,
      setItem: (key, value) => prefs.set(key, value),
    },
    require: name => {
      if (name === "@macui/lib") {
        return {
          Widget: { self: { webview: { listen: (event, listener) => handlers.set(event, listener) } } },
          MacUiCommand: { OpenFile: "open_file" },
          invoke: async (cmd, args) => actions.push([cmd, args.path]),
        };
      }
      assert.equal(name, "./state/items.svelte.ts");
      return { dockStateActions: { remove: id => actions.push(["remove", id]) } };
    },
  };
  runInNewContext(result.outputFiles[0].text, context);
  const folder = { type: "Folder", id: randomUUID(), path: "C:\\Fixture" };
  const getMenu = () => context.menu.getMenuForItem(key => key, folder);
  const menu = getMenu();
  const groups = menu.items.filter(item => item.type === "Submenu");
  assert.equal(groups.length, 3);
  const ids = [menu, ...groups].map(node => node.identifier);
  assert.equal(new Set(ids).size, 4);
  for (const id of ids) assert.match(id, /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i);
  const choose = item => handlers.get(item.callbackEvent)({ payload: { key: item.key } });
  for (const group of groups) {
    for (const item of group.items) {
      choose(item);
      const updated = getMenu().items.find(entry => entry.identifier === group.identifier);
      const checked = updated.items.filter(entry => entry.icon === "IoCheckmark");
      assert.equal(checked.length, 1);
      assert.equal(checked[0].key, item.key);
    }
  }
  assert.equal(actions.length, 0);
  choose(menu.items.find(entry => entry.key === "open-folder"));
  choose(menu.items.find(entry => entry.key === "remove"));
  assert.deepEqual(actions, [["open_file", folder.path], ["remove", folder.id]]);
});

test("folder preview trigger forwards the Dock's current folder options", async () => {
  const result = await build({
    entryPoints: ["src/ui/svelte/weg/previewWidget.ts"],
    bundle: true, format: "iife", globalName: "preview", write: false,
    external: ["@macui/lib", "@macui/lib/types", "./state/settings.svelte.ts", "./dockTarget"],
  });
  const prefs = new Map();
  const storage = {
    getItem: key => prefs.get(key) ?? null,
    setItem: (key, value) => prefs.set(key, value),
  };
  const triggers = [];
  const context = {
    devicePixelRatio: 2,
    localStorage: storage,
    require: name => {
      if (name === "@macui/lib") {
        return {
          MacUiCommand: { TriggerWidget: "trigger_widget" },
          invoke: async (command, args) => triggers.push([command, args]),
        };
      }
      if (name === "@macui/lib/types") {
        return {
          Alignment: { Center: "center", End: "end", Start: "start" },
          MacUiWegSide: { Bottom: "Bottom", Top: "Top", Left: "Left", Right: "Right" },
        };
      }
      if (name === "./state/settings.svelte.ts") {
        return {
          settingsState: {
            position: "Bottom",
            widgetRect: { hitboxRect: { top: 100, bottom: 500 }, webviewRect: { left: 10, top: 20 } },
          },
        };
      }
      assert.equal(name, "./dockTarget");
      return { captureDockTarget: async () => null };
    },
  };
  runInNewContext(result.outputFiles[0].text, context);

  const path = "C:\\Fixture";
  const folder = { id: "folder-1", path };
  const item = { getBoundingClientRect: () => ({ left: 20, right: 60, top: 30, bottom: 70 }) };
  const selections = [
    { sort: "modified", display: "folder", view: "list" },
    { sort: "kind", display: "stack", view: "fan" },
    { sort: "created", display: "folder", view: "grid" },
  ];
  for (const selection of selections) {
    for (const [option, value] of Object.entries(selection)) {
      prefs.set(`macui.dock.${option}.${path.toLowerCase()}`, value);
    }
    await context.preview.triggerPreviewWidget(item, [], undefined, folder);
    const customArgs = triggers.at(-1)[1].payload.customArgs;
    assert.equal(customArgs.folderPath, path);
    assert.deepEqual(JSON.parse(JSON.stringify(customArgs.folderOptions)), folderOptions(path, storage));
    assert.deepEqual(JSON.parse(JSON.stringify(customArgs.folderOptions)), selection);
  }
});
