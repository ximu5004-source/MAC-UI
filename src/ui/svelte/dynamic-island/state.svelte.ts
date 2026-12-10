import { Settings } from "@macui/lib";
import type { WidgetId } from "@macui/lib/types";
import { lazyRune } from "libs/ui/svelte/utils/LazyRune.svelte";
import { displayTime, millisecondsLeft, readTimer, updateTimer, type TimerAction, type TimerPhase } from "./timer";
import { dateState } from "libs/ui/svelte/runes/date.svelte";
import { daysUntil } from "./countdown";

export const islandId = "@macui/dynamic-island" as WidgetId;
const read = (settings: Settings) => {
  const config = settings.byWidget[islandId];
  const delay = config?.hoverDelayMs;
  return {
    timer: readTimer(config?.focusTimer),
    countdown: typeof config?.countdownDate === "string" ? config.countdownDate : null,
    hover: config?.openOnHover === true,
    delay: typeof delay === "number" && Number.isFinite(delay) ? Math.min(1000, Math.max(100, delay)) : 350,
    duration: config?.motionSpeed === "fast" ? 190 : config?.motionSpeed === "slow" ? 470 : 320,
    spring: config?.springMotion !== false,
    idleClock: config?.idleDisplay !== "name",
    language: settings.language,
  };
};
const stored = lazyRune(async () => read(await Settings.getAsync()));
void (async () => {
  await Settings.onChange(settings => { stored.value = read(settings); });
  await stored.init();
})().catch(console.error);

let now = $state(Date.now());
let saving = $state(false);
$effect.root(() => {
  $effect(() => {
    const timer = stored.snapshot?.timer;
    now = Date.now();
    if (!timer || !("end" in timer) || timer.end <= Date.now()) return;
    const interval = setInterval(() => {
      now = Date.now();
      if (now >= timer.end) clearInterval(interval);
    }, 500);
    return () => clearInterval(interval);
  });
});
const timeFormat = $derived(new Intl.DateTimeFormat(stored.snapshot?.language || undefined, { hour: "2-digit", minute: "2-digit" }));
const dateFormat = $derived(new Intl.DateTimeFormat(stored.snapshot?.language || undefined, { weekday: "short", month: "short", day: "numeric" }));
class IslandState {
  get preferences() { return stored.snapshot; }
  get localTime() { return timeFormat.format(dateState.date); }
  get localDate() { return dateFormat.format(dateState.date); }
  get today() {
    const now = new Date(dateState.date);
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  }
  get dayPercent() {
    const now = new Date(dateState.date);
    return Math.floor((now.getHours() * 60 + now.getMinutes()) / 1440 * 100);
  }
  get countdown() { return stored.snapshot?.countdown ?? null; }
  get daysLeft() { return daysUntil(this.countdown, new Date(dateState.date)); }
  get timer() { return stored.snapshot?.timer ?? null; }
  get left() { return millisecondsLeft(this.timer, now); }
  get time() { return displayTime(this.left); }
  get saving() { return saving; }
  async change(action: TimerAction, minutes = 25, phase: TimerPhase = "focus") {
    await this.update(settings => ({ focusTimer: updateTimer(read(settings).timer, action, Date.now(), minutes, phase) }));
  }
  async setCountdown(date: string | null) {
    if (date !== null && daysUntil(date, new Date()) === null) return;
    await this.update(() => ({ countdownDate: date }));
  }
  private async update(patch: (settings: Settings) => Record<string, unknown>) {
    if (saving) return;
    saving = true;
    try {
      const settings = await Settings.getAsync();
      settings.inner.byWidget[islandId] = { ...(settings.inner.byWidget[islandId] ?? { enabled: true }), ...patch(settings) };
      await settings.save();
      now = Date.now();
      stored.value = read(settings);
    } finally { saving = false; }
  }
}
export const island = new IslandState();
