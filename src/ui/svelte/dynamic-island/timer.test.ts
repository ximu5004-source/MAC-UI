import assert from "node:assert/strict";
import { test } from "node:test";
import { displayTime, millisecondsLeft, readTimer, updateTimer } from "./timer";

test("running timers survive a reload, pause across sleep, resume, and stop at zero", () => {
  const timer = updateTimer(null, "start", 1000, 5);
  assert.equal(displayTime(millisecondsLeft(readTimer(JSON.parse(JSON.stringify(timer))), 1250)), "5:00");
  const paused = updateTimer(timer, "pause", 2000, 5);
  assert.equal(millisecondsLeft(paused, 9000000), 299000);
  const resumed = updateTimer(paused, "resume", 9000000, 5);
  assert.equal(displayTime(millisecondsLeft(resumed, 9299000)), "0:00");
  assert.equal(updateTimer(resumed, "clear", 9299000, 5), null);
});
test("missing and malformed previous values cannot start a countdown", () => {
  for (const bad of [null, undefined, {}, { end: "12" }, { remaining: -3 }, { remaining: Infinity }]) {
    assert.equal(readTimer(bad), null);
  }
});

test("break phase and duration survive pause, reload and resume", () => {
  const start = updateTimer(null, "start", 1000, 15, "longBreak");
  const paused = updateTimer(start, "pause", 1500, 25);
  const restored = readTimer(JSON.parse(JSON.stringify(paused)));
  assert.deepEqual(updateTimer(restored, "resume", 2000, 25), { end: 901500, duration: 900000, phase: "longBreak" });
  assert.equal(millisecondsLeft(restored, 999999), 899500);
});

test("existing focus timers keep their deadline without inventing a duration", () => {
  const legacy = readTimer({ end: 12345 });
  assert.equal(legacy?.phase, "focus");
  assert.equal(legacy?.duration, undefined);
  assert.equal(millisecondsLeft(legacy, 10000), 2345);
  const paused = readTimer({ remaining: 3210 });
  assert.equal(millisecondsLeft(updateTimer(paused, "resume", 0, 5), 100), 3110);
});
