export type TimerPhase = "focus" | "shortBreak" | "longBreak";
export const defaultMinutes = { focus: 25, shortBreak: 5, longBreak: 15 } as const;
export type FocusTimer = (({ end: number } | { remaining: number }) & { phase: TimerPhase; duration?: number }) | null;
export type TimerAction = "start" | "pause" | "resume" | "clear";

export function readTimer(value: unknown): FocusTimer {
  if (!value || typeof value !== "object") return null;
  // Timers saved before the Pomodoro page only stored the deadline or remaining time.
  const phase = "phase" in value && (value.phase === "shortBreak" || value.phase === "longBreak") ? value.phase : "focus";
  const duration = "duration" in value && typeof value.duration === "number" && Number.isSafeInteger(value.duration)
    && value.duration > 0 && value.duration <= 180 * 60000 ? value.duration : undefined;
  if ("end" in value && typeof value.end === "number" && Number.isSafeInteger(value.end) && value.end > 0) {
    return { end: value.end, phase, duration };
  }
  if ("remaining" in value && typeof value.remaining === "number" && Number.isSafeInteger(value.remaining) &&
      value.remaining > 0 && value.remaining <= 180 * 60000) return { remaining: value.remaining, phase, duration };
  return null;
}
export function millisecondsLeft(timer: FocusTimer, now: number): number {
  if (!timer) return 0;
  return "remaining" in timer ? timer.remaining : Math.max(0, timer.end - now);
}
export function updateTimer(timer: FocusTimer, action: TimerAction, now: number, minutes: number, phase: TimerPhase = "focus"): FocusTimer {
  switch (action) {
    case "start": {
      const duration = Math.max(1, Math.min(180, Math.round(minutes) || defaultMinutes[phase])) * 60000;
      return { end: now + duration, duration, phase };
    }
    case "clear": return null;
    case "pause": return timer && "end" in timer && timer.end > now
      ? { remaining: timer.end - now, phase: timer.phase, duration: timer.duration } : timer;
    case "resume": return timer && "remaining" in timer
      ? { end: now + timer.remaining, phase: timer.phase, duration: timer.duration } : timer;
  }
}
export function displayTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
