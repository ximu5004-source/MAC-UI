import assert from "node:assert/strict";
import test from "node:test";
import { dockLens } from "./magnification.ts";

const row = Array.from({length: 10}, (_, i) => ({ center: 80 + 50 * i, width: 44, icon: i !== 7 }));

test("a divider and its pointer hit area bring every icon back to rest", () => {
  const cells = row.map(cell => cell.icon ? cell : { ...cell, width: 1 });
  const center = cells[7]!.center;
  for (const dx of [-4, -0.5, 0, 0.5, 4]) {
    const lens = dockLens(cells, center + dx, 44, 8);
    assert.ok(lens.every(({ scale, offset }) => scale === 1 && offset === 0));
  }
  assert.ok(dockLens(cells, cells[8]!.center, 44, 8)[8]!.scale > 1);
});

test("magnification reaches both ends and tapers across adjacent icons", () => {
  for (const i of [0, 4, 9]) {
    const lens = dockLens(row, row[i]!.center, 44, 8);
    assert.equal(lens[i]!.scale, 1.44);
    assert.ok(lens[i < 9 ? i + 1 : 8]!.scale > 1);
    assert.equal(lens[7]!.scale, 1);
  }
  const between = dockLens(row, 155, 44, 8);
  assert.equal(between[1]!.scale, between[2]!.scale);
  assert.equal(between[8]!.scale, 1);
});

test("the launchpad and trash stay inside the 14-icon Dock while the cursor sweeps the row", () => {
  const icons = Array.from({ length: 14 }, (_, i) => ({ center: 154 + 53.8 * i, width: 45, icon: true }));
  for (const dock of [icons, row]) {
    const left = dock[0]!.center - dock[0]!.width / 2;
    const right = dock.at(-1)!.center + dock.at(-1)!.width / 2;
    for (let x = left - 10; x <= right + 10; x++) {
      let end = left - 2;
      const lens = dockLens(dock, x, dock[0]!.width);
      for (const [i, {offset, scale}] of lens.entries()) {
        const middle = dock[i]!.center + offset;
        const half = dock[i]!.width * scale / 2;
        assert.ok(middle - half >= end + 2 - 1e-6);
        end = middle + half;
      }
      assert.ok(Math.abs(end - right) < 1e-6);
      assert.ok(Math.abs(lens[0]!.offset - (lens[0]!.scale - 1) * dock[0]!.width / 2) < 1e-6);
    }
  }
  assert.deepEqual(dockLens([], 25, 44), []);
});

test("a very short Dock caps magnification and retains four pixels of edge padding", () => {
  const lens = dockLens(row.slice(0, 2), 80, 44, 8);
  assert.ok(lens[0]!.scale > 1 && lens[0]!.scale < 1.44);
  assert.ok(lens[0]!.offset - (lens[0]!.scale - 1) * 22 >= -4.00001);
  assert.ok(lens[1]!.offset + (lens[1]!.scale - 1) * 22 <= 4.00001);
});
