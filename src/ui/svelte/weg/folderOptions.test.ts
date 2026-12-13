import assert from "node:assert/strict";
import test from "node:test";
import { folderOptions, folderView, saveFolderOption, sortedFolder } from "./folderOptions.ts";

test("Dock presentation, view and sort belong to the mapped folder", () => {
  const prefs = new Map<string, string>();
  const storage = {
    getItem: (name: string) => prefs.get(name) ?? null,
    setItem: (name: string, value: string) => { prefs.set(name, value); },
  };
  const path = "C:\\Pictures";
  assert.deepEqual(folderOptions(path, storage), { display: "stack", view: "auto", sort: "name" });
  for (const key of ["folder-display-folder", "folder-view-list", "folder-sort-created"]) {
    assert.ok(saveFolderOption(path, key, storage));
  }
  assert.equal(saveFolderOption(path, "folder-view-unknown", storage), false);
  assert.deepEqual(folderOptions(path.toLowerCase(), storage), { display: "folder", view: "list", sort: "created" });
  assert.equal(folderOptions(path + "\\Archive", storage).view, "auto");
});

test("Auto chooses a fan for small horizontal stacks, a grid for large and vertical ones", () => {
  assert.equal(folderView("auto", 3, "Bottom"), "fan");
  assert.equal(folderView("auto", 88, "Bottom"), "grid");
  assert.equal(folderView("auto", 3, "Left"), "grid");
  assert.equal(folderView("list", 3, "Right"), "list");
  assert.equal(folderView("fan", 88, "Top"), "fan");
});

test("Manual fan, list and grid selections remain available for 88 items on every Dock side", () => {
  for (const side of ["Top", "Bottom", "Left", "Right"]) {
    assert.equal(folderView("fan", 88, side), "fan", `${side} keeps manual fan mode`);
    assert.equal(folderView("list", 88, side), "list", `${side} keeps manual list mode`);
    assert.equal(folderView("grid", 88, side), "grid", `${side} keeps manual grid mode`);
  }
  for (const side of ["Left", "Right"]) {
    assert.equal(folderView("auto", 3, side), "grid", `${side} uses grid for small automatic folders`);
    assert.equal(folderView("auto", 88, side), "grid", `${side} uses grid for large automatic folders`);
  }
});

test("Stack and panel share natural ordering and independent timestamps", () => {
  const entries = ["a10.jpg", "a2.png", "a1.txt"].map((name, i) => ({
    name, path: name, directory: false, modifiedMs: i, createdMs: 10 - i,
  }));
  assert.deepEqual(sortedFolder(entries, "name").map(e => e.name), ["a1.txt", "a2.png", "a10.jpg"]);
  assert.equal(sortedFolder(entries, "kind")[0]?.name, "a10.jpg");
  assert.equal(sortedFolder(entries, "created")[0]?.name, "a10.jpg");
  assert.equal(sortedFolder(entries, "modified")[0]?.name, "a1.txt");
  assert.equal(entries[0]?.name, "a10.jpg");
});
