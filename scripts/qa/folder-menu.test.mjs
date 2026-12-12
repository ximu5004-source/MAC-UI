import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { build } from "esbuild";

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
