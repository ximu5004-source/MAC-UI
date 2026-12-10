<script lang="ts">
  import { t } from "libs/ui/svelte/utils/i18n";
  import { Icon } from "libs/ui/svelte/components/Icon";
  import { island } from "./state.svelte";
  import { defaultMinutes, displayTime, type TimerAction, type TimerPhase } from "./timer";

  let { onTimerChange }: { onTimerChange: (action: TimerAction, minutes: number, phase: TimerPhase) => Promise<void> } = $props();
  const phases = ["focus", "shortBreak", "longBreak"] as const;
  const presets = { focus: [5, 15, 25, 45], shortBreak: [3, 5, 10], longBreak: [10, 15, 20] };
  let selected = $state<TimerPhase>("focus");
  let minutes = $state<Record<TimerPhase, number>>({ ...defaultMinutes });
  let failed = $state(false);
  const timer = $derived(island.timer);
  const phase = $derived(timer?.phase ?? selected);
  const timerState = $derived(!timer ? "ready" : island.left <= 0 ? "complete" : "remaining" in timer ? "paused" : "running");
  const remaining = $derived(timer ? island.left : minutes[phase] * 60000);
  const digits = $derived(displayTime(remaining).split(":"));
  const fraction = $derived(!timer ? 1 : timer.duration ? Math.min(1, remaining / timer.duration) : null);
  const next = $derived(phase === "focus" ? "shortBreak" : "focus");
  const status = $derived(timerState === "running" ? (phase === "focus" ? "focusing" : "resting")
    : timerState === "complete" ? (phase === "focus" ? "finished" : "break_finished") : timerState);
  async function change(action: TimerAction, target = phase) {
    failed = false;
    try {
      await onTimerChange(action, minutes[target], target);
      selected = target;
    } catch { failed = true; }
  }
</script>

<section class="pomodoro" aria-label={$t("island.pomodoro")} data-phase={phase} data-state={timerState}>
  <div class="phases" role="group" aria-label={$t("island.phase")}>
    {#each phases as option}
      <button type="button" aria-pressed={phase === option} disabled={!!timer || island.saving}
        onclick={() => selected = option}>{$t("island." + option)}</button>
    {/each}
  </div>
  <div class="dial">
    <svg viewBox="0 0 200 200" aria-hidden="true">
      {#each Array(60) as _, i}
        <line x1="100" y1="9" x2="100" y2={i % 5 === 0 ? 17 : 13} transform={`rotate(${i * 6} 100 100)`} class:major={i % 5 === 0} />
      {/each}
      <circle class="track" cx="100" cy="100" r="76" />
      {#if fraction !== null}
        <circle class="arc" cx="100" cy="100" r="76" pathLength="100" stroke-dasharray="100" stroke-dashoffset={100 * (1 - fraction)} transform="rotate(-90 100 100)" />
      {/if}
    </svg>
    <div class="face">
      <span class="signal" aria-hidden="true"><i></i><i></i><i></i></span>
      <div class="digits" role="timer" aria-live="off" aria-label={displayTime(remaining)}>
        <span>{digits[0]}:</span>{#key digits[1]}<span class="seconds">{digits[1]}</span>{/key}
      </div>
      <span class="status" role="status">{$t("island." + status)}</span>
    </div>
  </div>
  <div class="controls">
    {#if !timer}
      <select bind:value={minutes[phase]} aria-label={$t("island.duration")}>
        {#each presets[phase] as n}<option value={n}>{$t("island.minutes", { n: String(n) })}</option>{/each}
      </select>
      <button class="primary" disabled={island.saving} onclick={() => change("start")}><Icon iconName="IoPlay" />{$t("island.start")}</button>
    {:else}
      {#if timerState === "complete"}
        <button class="primary" disabled={island.saving} onclick={() => change("start", next)}>
          <Icon iconName="IoPlay" />{$t(phase === "focus" ? "island.start_break" : "island.start_focus")}
        </button>
      {:else}
        <button class="primary" disabled={island.saving} onclick={() => change(timerState === "paused" ? "resume" : "pause")}>
          <Icon iconName={timerState === "paused" ? "IoPlay" : "IoPause"} />{$t(timerState === "paused" ? "island.resume" : "island.pause")}
        </button>
      {/if}
      <button disabled={island.saving} onclick={() => change("clear")}>{$t(timerState === "complete" ? "island.done" : "island.end")}</button>
    {/if}
  </div>
  {#if failed}<p role="alert">{$t("island.save_failed")}</p>{/if}
</section>

<style>
  .pomodoro { --tone: #ff997c; --tone-ink: #26110d; display: grid; justify-items: center; gap: 8px; padding: 6px 0 4px; color: #fff; animation: arrive 280ms ease-out both; }
  .pomodoro[data-phase="shortBreak"] { --tone: #86ddbd; --tone-ink: #06251b; }
  .pomodoro[data-phase="longBreak"] { --tone: #a9baff; --tone-ink: #11182e; }
  .phases, .controls { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 6px; }
  .pomodoro button, .pomodoro select { appearance: auto; cursor: pointer; border: 0; border-radius: 999px; background: #202020; color: #eee; padding: 7px 13px; font: 600 12px/1.4 "Segoe UI", sans-serif; }
  .phases button { color: #b4b4b4; background: transparent; padding: 5px 12px; }
  .phases button[aria-pressed="true"] { background: #242424; color: var(--tone); }
  .phases button:disabled { cursor: default; opacity: 1; }
  .dial { position: relative; width: min(100%, 210px); aspect-ratio: 1; }
  .dial svg { display: block; width: 100%; height: 100%; overflow: visible; }
  line { stroke: #353535; stroke-width: 1.4; } line.major { stroke: #858585; stroke-width: 2; }
  circle { fill: none; stroke-width: 4; }
  .track { stroke: #323232; } .arc { stroke: var(--tone); stroke-linecap: round; transition: stroke-dashoffset .48s linear, stroke .4s ease; }
  .face { position: absolute; inset: 18%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; }
  .signal { display: flex; align-items: center; justify-content: center; height: 16px; gap: 3px; color: var(--tone); }
  .signal i { width: 3px; height: 6px; background: currentColor; border-radius: 3px; }
  .signal i:nth-child(2) { height: 12px; }
  [data-state="running"] .signal i { animation: breathe 1.9s ease-in-out infinite alternate; }
  [data-state="running"] .signal i:nth-child(2) { animation-delay: -.8s; }
  [data-state="running"] .signal i:nth-child(3) { animation-delay: -1.4s; }
  [data-state="paused"] .signal i { height: 10px; } [data-state="paused"] .signal i:last-child { display: none; }
  [data-state="complete"] .face { animation: finish .55s ease-out; }
  .digits { display: flex; align-items: baseline; font: 600 clamp(28px, 9vw, 40px)/1.12 "Segoe UI", sans-serif; font-variant-numeric: tabular-nums; letter-spacing: -1.8px; overflow: hidden; }
  [data-state="running"] .seconds { animation: tick 220ms ease-out; } .status { color: #c1c1c1; font-size: 12px; }
  .controls { min-height: 35px; } .controls .primary { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-width: 94px; color: var(--tone-ink); background: var(--tone); }
  button:enabled { transition: transform .16s ease, background-color .2s, color .2s; }
  button:enabled:active { transform: scale(.96); }
  button:focus-visible, select:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
  p { margin: 0; color: #ffb9ab; font-size: 12px; }
  @keyframes arrive { from { opacity: 0; transform: translateY(5px); } }
  @keyframes tick { from { opacity: .6; transform: translateY(.18em); } }
  @keyframes breathe { from { transform: scaleY(.65); } to { transform: scaleY(1.4); } }
  @keyframes finish { 45% { transform: scale(1.06); } }
  :global(html[data-widget-hidden]) .signal i { animation-play-state: paused; }
  @media (prefers-reduced-motion: reduce) {
    .pomodoro, .pomodoro *, .pomodoro button { animation: none !important; transition: none !important; }
  }
</style>
