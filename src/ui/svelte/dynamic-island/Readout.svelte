<script lang="ts">
  import { convertFileSrc } from "@tauri-apps/api/core";
  import { island } from "./state.svelte";
  import { nowPlayingState } from "../fancy-toolbar/modules/now-playing/state.svelte";
  let { finished, title }: { finished: string; title: string } = $props();
  const session = $derived(nowPlayingState.session);
  const activity = $derived(island.timer ? (island.left ? island.time : finished) :
    session?.title || (island.preferences?.idleClock === false ? title : ""));
</script>

<span class="date">{island.localDate}</span>
<time>{island.localTime}</time>
{#if activity}
  <span class="activity">
    {#if island.timer}<span class="dot" data-phase={island.timer.phase} class:paused={"remaining" in island.timer}></span>
    {:else if session?.thumbnail}<img alt="" src={convertFileSrc(session.thumbnail)} />{/if}
    <span class="label">{activity}</span>
  </span>
{/if}

<style>
  .date, time { flex: none; white-space: nowrap; }
  .date { color: #d4d4d4; font-size: 11px; font-weight: 500; }
  time { color: #fff; font-variant-numeric: tabular-nums; }
  .activity { display: inline-flex; align-items: center; gap: 5px; min-width: 0; border-left: 1px solid #393939; padding-left: 7px; }
  .label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .dot { width: 6px; height: 6px; border-radius: 50%; background: #ff997c; flex: none; }
  .dot[data-phase="shortBreak"] { background: #86ddbd; }
  .dot[data-phase="longBreak"] { background: #a9baff; }
  .dot.paused { background: none; border: 1px solid #c6c6c6; }
  img { width: 15px; height: 15px; border-radius: 4px; flex: none; }
</style>
