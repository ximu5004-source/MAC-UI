import assert from "node:assert/strict";
import test from "node:test";
import { fileName, uniquePaths } from "./shelf.ts";

test("file shelf deduplicates Windows paths while retaining spelling and order", () => {
  const paths = ["C:\\Users\\文件.txt", "\\\\share\\Docs\\", "D:\\"];
  assert.deepEqual(uniquePaths([...paths, "c:/users/文件.txt", "\\\\SHARE\\docs", "d:/"]), paths);
  assert.equal(fileName(paths[0]!), "文件.txt");
  assert.equal(fileName(paths[1]!), "Docs");
  assert.equal(fileName(paths[2]!), "D:");
});

test("invalid transfers never add relative paths or non-file text", () => {
  assert.deepEqual(uniquePaths(["", null, 4, ".", "http://example.com", "C:relative", "C:\\x\0y"]), []);
  assert.deepEqual(uniquePaths({}), []);
});
