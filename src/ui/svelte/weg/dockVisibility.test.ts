import assert from "node:assert/strict";
import { test } from "node:test";
import { atDockEdge, gameCoversMonitor, shouldHideDock } from "./dockVisibility";

type GameFocus = Parameters<typeof gameCoversMonitor>[0];
type TrackedWindow = NonNullable<Parameters<typeof gameCoversMonitor>[1]>;

const gameMonitor = {
  id: "left-monitor",
  scaleFactor: 1,
  rect: { left: -1920, top: -200, right: 0, bottom: 880 },
};

const gameRect = gameMonitor.rect;

const makeGameFocus = (overrides: Partial<GameFocus> = {}): GameFocus => ({
  hwnd: 71,
  monitor: gameMonitor.id,
  class: "UnityWndClass",
  exe: "C:\\Games\\Sample\\game.exe",
  isFullscreened: false,
  rect: gameRect,
  ...overrides,
});

const makeTrackedWindow = (overrides: Partial<TrackedWindow> = {}): TrackedWindow => ({
  monitor: gameMonitor.id,
  isIconic: false,
  isFullscreen: false,
  rect: gameRect,
  process: { path: "C:\\Games\\Sample\\game.exe" },
  ...overrides,
});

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

test("game coverage follows monitor bounds, fullscreen state, and game identification", () => {
  const withinTwoPixels = { left: -1918, top: -198, right: -2, bottom: 878 };
  const partlyOutside = { left: -1923, top: -203, right: 3, bottom: 883 };
  const partialWindow = { left: -1800, top: -100, right: -200, bottom: 700 };
  const cases: Array<{
    name: string;
    focus?: Partial<GameFocus>;
    tracked?: Partial<TrackedWindow> | null;
    gameMode: boolean;
    expected: boolean;
  }> = [
    { name: "negative monitor coordinates and 2px undersizing", focus: { rect: withinTwoPixels }, tracked: { rect: withinTwoPixels }, gameMode: false, expected: true },
    { name: "overcoverage beyond display edges", focus: { rect: partlyOutside }, gameMode: false, expected: true },
    { name: "Unity class without a tracked window", focus: { class: "UnityWndClass" }, tracked: null, gameMode: false, expected: true },
    { name: "Unreal fullscreen with no rectangle", focus: { class: "UnrealWindow", isFullscreened: true, rect: null }, tracked: null, gameMode: false, expected: true },
    { name: "Steam common game path", focus: { class: "GameWindow", exe: "C:\\Steam\\steamapps\\common\\Example\\game.exe" }, tracked: null, gameMode: false, expected: true },
    { name: "GameMode borderless fullscreen-sized window", focus: { class: "GameWindow" }, gameMode: true, expected: true },
    { name: "windowed game", focus: { rect: partialWindow }, tracked: { rect: partialWindow }, gameMode: false, expected: false },
    { name: "GameMode does not identify a partial window as covering the monitor", focus: { rect: partialWindow }, tracked: { rect: partialWindow }, gameMode: true, expected: false },
    { name: "fullscreen browser", focus: { class: "Chrome_WidgetWin_1", exe: "browser.exe", isFullscreened: true }, tracked: { isFullscreen: true }, gameMode: false, expected: false },
    { name: "unrecognized app without a tracked window", focus: { class: "Browser", exe: "browser.exe" }, tracked: null, gameMode: false, expected: false },
    { name: "window inset beyond its resize frame", focus: { rect: { ...gameRect, left: -1911 } }, tracked: null, gameMode: false, expected: false },
    { name: "focus on another monitor", focus: { monitor: "right-monitor" }, tracked: { monitor: "right-monitor" }, gameMode: true, expected: false },
    { name: "tracked window on another monitor", tracked: { monitor: "right-monitor" }, gameMode: true, expected: false },
    { name: "minimized foreground window", tracked: { isIconic: true }, gameMode: true, expected: false },
    { name: "game process has exited", focus: { hwnd: 0 }, gameMode: true, expected: false },
    { name: "Progman desktop", focus: { class: "Progman" }, gameMode: true, expected: false },
    { name: "WorkerW desktop", focus: { class: "WorkerW" }, gameMode: true, expected: false },
  ];

  for (const scenario of cases) {
    const focus = makeGameFocus(scenario.focus);
    const tracked = scenario.tracked === null
      ? undefined
      : makeTrackedWindow(scenario.tracked);
    assert.equal(
      gameCoversMonitor(focus, tracked, gameMonitor, scenario.gameMode),
      scenario.expected,
      scenario.name,
    );
  }
});

test("borderless windows with a DWM resize frame follow the display scale", () => {
  const screen = { id: "4k", scaleFactor: 1, rect: { left: 0, top: 0, right: 3840, bottom: 2160 } };
  const focus = makeGameFocus({
    monitor: screen.id, class: "GameWindow", rect: { left: 7, top: 1, right: 3833, bottom: 2153 },
  });
  assert.ok(gameCoversMonitor(focus, undefined, screen, true));
  assert.ok(!gameCoversMonitor(focus, undefined, screen, false));
  const scaled = { ...focus, rect: { left: 11, top: 2, right: 3829, bottom: 2149 } };
  assert.ok(gameCoversMonitor(scaled, undefined, { ...screen, scaleFactor: 1.5 }, true));
  assert.ok(!gameCoversMonitor(scaled, undefined, screen, true));
});
