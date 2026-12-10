import assert from "node:assert/strict";
import { test } from "node:test";
import { islandPlacement } from "./placement";
import { daysUntil } from "./countdown";

test("the collapsed header matches the toolbar across both edges of a secondary 150% monitor", () => {
  const monitor = { left: -1920, right: 0, top: -240, bottom: 840 };
  for (const bottom of [true, false]) {
    for (const left of [-1918, -1100, -242]) {
      const top = bottom ? 799 : -238;
      const capsule = { left, right: left + 240, top, bottom: top + 39 };
      const sheet = islandPlacement({ capsule, monitor, scale: 1.5, bottom })!;
      assert.ok(sheet.desiredPosition.x >= monitor.left);
      assert.ok(sheet.desiredPosition.x + sheet.width * 1.5 <= monitor.right);
      assert.equal(sheet.desiredPosition.x + sheet.inset * 1.5, capsule.left);
      assert.equal(sheet.desiredPosition.y, bottom ? capsule.bottom : capsule.top);
      assert.equal(sheet.capsuleWidth * 1.5, 240);
      assert.equal(sheet.capsuleHeight * 1.5, 39);
    }
  }
  assert.equal(islandPlacement({ monitor, capsule: monitor, scale: 0 }), null);
});

test("countdown measures local calendar days across month and leap-year boundaries", () => {
  const evening = new Date(2028, 1, 28, 23, 59);
  assert.equal(daysUntil("2028-03-01", evening), 2);
  assert.equal(daysUntil("2028-02-28", evening), 0);
  assert.equal(daysUntil("2028-02-27", evening), -1);
  assert.equal(daysUntil("2027-02-29", evening), null);
  assert.equal(daysUntil(null, evening), null);
});

test("the performance dashboard fits a narrow monitor and keeps its capsule anchor at 150% scale", () => {
  const monitor = { left: -480, right: 0, top: 0, bottom: 630 };
  const capsule = { left: -320, right: -180, top: 40, bottom: 79 };
  const sheet = islandPlacement({ capsule, monitor, scale: 1.5, bottom: false })!;
  assert.equal(sheet.width, 320);
  assert.equal(sheet.desiredPosition.x, -480);
  assert.equal(sheet.desiredPosition.x + sheet.inset * 1.5, capsule.left);
  assert.equal(sheet.maxHeight * 1.5, monitor.bottom - capsule.top);
});
