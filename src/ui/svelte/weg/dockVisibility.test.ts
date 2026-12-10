import assert from "node:assert/strict";
import { test } from "node:test";
import { atDockEdge, shouldHideDock } from "./dockVisibility";

test("all sides include corners and exclude neighboring monitors", () => {
  const screen = { left: -3840, top: -200, right: 0, bottom: 1960 };
  const corner = { x: -1, y: 1959 };
  assert.ok(atDockEdge(screen, "Bottom", corner));
  assert.ok(atDockEdge(screen, "Right", corner));
  assert.ok(atDockEdge(screen, "Left", { x: -3840, y: -200 }));
  assert.ok(atDockEdge(screen, "Top", { x: -3840, y: -200 }));
  assert.ok(!atDockEdge(screen, "Right", { x: 0, y: 1500 }));
  assert.ok(!atDockEdge(screen, "Bottom", { x: -1, y: 1960 }));
});

test("overlapping and fullscreen windows yield to edge activation, focus and dragging", () => {
  for (const mode of ["Always", "Never", "OnOverlap"] as const) {
    assert.equal(shouldHideDock(mode, true, true, false), true);
    assert.equal(shouldHideDock(mode, true, true, true), false);
    assert.equal(shouldHideDock(mode, true, false, true), false);
  }
  assert.equal(shouldHideDock("OnOverlap", true, false, false), true);
  assert.equal(shouldHideDock("OnOverlap", false, false, false), false);
  assert.equal(shouldHideDock("Never", true, false, false), false);
});
