import assert from "node:assert/strict";
import { test } from "node:test";
import type { WegItem } from "@macui/lib/types";
import { arrangeDockItems, followsDockDivider, isFixedItem, isFixedPlugin, isTemporaryApp } from "./fixedItems";

type AppItem = Extract<WegItem, { type: "AppOrFile" }>;
type PluginItem = Extract<WegItem, { type: "Plugin" }>;

const START_MENU = "@default/weg-start-menu";
const TRASH_BIN = "@default/weg-trash-bin";
const EXPLORER_UMID = "Microsoft.Windows.Explorer";

const app = (id: string, overrides: Partial<AppItem> = {}): AppItem => ({
  type: "AppOrFile",
  id,
  displayName: id,
  umid: null,
  path: `C:\\Apps\\${id}.exe`,
  pinned: true,
  preventPinning: false,
  relaunch: null,
  ...overrides,
});

const plugin = (id: string, pluginId: string): PluginItem => ({
  type: "Plugin",
  id,
  plugin: pluginId as PluginItem["plugin"],
});

const separator = (id: string): Extract<WegItem, { type: "Separator" }> => ({ type: "Separator", id });

test("only the built-in start menu and trash plugins are fixed", () => {
  assert.equal(isFixedPlugin(START_MENU), true);
  assert.equal(isFixedPlugin(TRASH_BIN), true);
  assert.equal(isFixedPlugin("@default/weg-show-desktop"), false);
  assert.equal(isFixedPlugin("@custom/weg-trash-bin"), false);

  assert.equal(isFixedItem(plugin("start-menu", START_MENU)), true);
  assert.equal(isFixedItem(plugin("trash-bin", TRASH_BIN)), true);
  assert.equal(isFixedItem(plugin("show-desktop", "@default/weg-show-desktop")), false);
});

test("Explorer is fixed by its UMID only when relaunch arguments are blank", () => {
  const explorer = (args: string | string[] | null) => app("explorer", {
    umid: EXPLORER_UMID,
    relaunch: { command: "explorer.exe", args, workingDir: null, icon: null },
  });

  assert.equal(isFixedItem(app("explorer-without-relaunch", { umid: EXPLORER_UMID })), true);
  assert.equal(isFixedItem(explorer(null)), true);
  assert.equal(isFixedItem(explorer("  \t ")), true);
  assert.equal(isFixedItem(explorer([])), true);
  assert.equal(isFixedItem(explorer(["", "   "])), true);

  assert.equal(isFixedItem(explorer("/select,C:\\Pictures")), false);
  assert.equal(isFixedItem(explorer(["/n", "C:\\Pictures"])), false);
  assert.equal(isFixedItem(app("other-app", { umid: "Microsoft.Windows.Notepad" })), false);
  assert.equal(isFixedItem(app("other-app-with-explorer-args", {
    umid: "Microsoft.Windows.Notepad",
    relaunch: { command: "explorer.exe", args: null, workingDir: null, icon: null },
  })), false);
});

test("arranging after a drag restores fixed positions and preserves other items and separator order", () => {
  const explorer = app("explorer", { umid: EXPLORER_UMID });
  const startMenu = plugin("start-menu", START_MENU);
  const trashBin = plugin("trash-bin", TRASH_BIN);
  const rightApp = app("right-app");
  const leftSeparator = separator("separator-left");
  const centerApp = app("center-app");
  const rightSeparator = separator("separator-right");
  const leftApp = app("left-app");
  const utility = plugin("utility", "@custom/utility");

  const proposedDragOrder: WegItem[] = [
    trashBin,
    rightApp,
    leftSeparator,
    centerApp,
    rightSeparator,
    startMenu,
    explorer,
    leftApp,
    utility,
  ];

  assert.deepEqual(arrangeDockItems(proposedDragOrder), [
    explorer,
    startMenu,
    rightApp,
    leftSeparator,
    centerApp,
    rightSeparator,
    leftApp,
    utility,
    trashBin,
  ]);
});

test("arranging keeps the first copy of each fixed item and preserves repeated ordinary items", () => {
  const firstExplorer = app("explorer-first", { umid: EXPLORER_UMID });
  const duplicateExplorer = app("explorer-duplicate", { umid: EXPLORER_UMID });
  const firstStartMenu = plugin("start-menu-first", START_MENU);
  const duplicateStartMenu = plugin("start-menu-duplicate", START_MENU);
  const firstTrashBin = plugin("trash-bin-first", TRASH_BIN);
  const duplicateTrashBin = plugin("trash-bin-duplicate", TRASH_BIN);
  const repeatedOrdinary = app("ordinary");
  const items: WegItem[] = [
    firstStartMenu,
    firstExplorer,
    duplicateExplorer,
    duplicateStartMenu,
    repeatedOrdinary,
    firstTrashBin,
    duplicateTrashBin,
    repeatedOrdinary,
  ];

  assert.deepEqual(arrangeDockItems(items), [
    firstExplorer,
    firstStartMenu,
    repeatedOrdinary,
    repeatedOrdinary,
    firstTrashBin,
  ]);
});

test("temporary apps and mapped folders follow the divider in stable order across layout groups", () => {
  const first = app("one", { pinned: false });
  const second = app("two", { pinned: false, preventPinning: true });
  const pinned = app("pinned");
  const explorer = app("explorer", { umid: EXPLORER_UMID });
  const launchpad = plugin("launcher", START_MENU);
  const bin = plugin("trash", TRASH_BIN);
  const folder: WegItem = { id: "folder", type: "Folder", path: "C:\\Folder" };
  const start = separator("left");
  const end = separator("right");
  const arranged = arrangeDockItems([first, start, second, pinned, bin, end, folder, explorer, launchpad]);
  assert.deepEqual(arranged, [explorer, launchpad, start, pinned, end, first, second, folder, bin]);
  assert.deepEqual(arranged.filter(isTemporaryApp), [first, second]);
  assert.deepEqual(arranged.filter(followsDockDivider), [first, second, folder, bin]);
  assert.deepEqual(arrangeDockItems(arranged), arranged);
  assert.deepEqual(arrangeDockItems([second, pinned, first, folder]), [pinned, second, first, folder]);
  const another: WegItem = { ...folder, id: "second-folder" };
  const closed = arrangeDockItems([folder, start, pinned, another, bin, end]);
  assert.deepEqual(closed, [start, pinned, end, folder, another, bin]);
  assert.equal(closed.find(followsDockDivider), folder);
  assert.equal([pinned, bin].find(followsDockDivider), bin);
});

test("arranging dock items is idempotent", () => {
  const items: WegItem[] = [
    app("ordinary-first"),
    plugin("trash-bin", TRASH_BIN),
    plugin("start-menu", START_MENU),
    app("explorer", { umid: EXPLORER_UMID }),
    separator("separator"),
    app("ordinary-last"),
  ];

  const arranged = arrangeDockItems(items);
  assert.deepEqual(arrangeDockItems(arranged), arranged);
});
