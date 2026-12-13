<script lang="ts">
  import { invoke, MacUiCommand, MacUiEvent, subscribe, Widget } from "@macui/lib";
  import { onMount } from "svelte";
  import { convertFileSrc } from "@tauri-apps/api/core";
  import { Icon } from "libs/ui/svelte/components/Icon";
  import { t } from "libs/ui/svelte/utils/i18n";
  import { nowPlayingState } from "../fancy-toolbar/modules/now-playing/state.svelte";
  import { island } from "./state.svelte";
  import Pomodoro from "./Pomodoro.svelte";
  import { popup } from "./popup.svelte";
  import Readout from "./Readout.svelte";
  import Calendar from "../calendar-popup/app.svelte";
  import Performance from "./Performance.svelte";
  import Clipboard from "./Clipboard.svelte";
  import FileShelf from "./FileShelf.svelte";
  import { shelf } from "./shelf.svelte";
  import { uniquePaths } from "./shelf";
  import "./tools.css";
  import { containsPoint } from "../weg-preview/hoverBounds";

  onMount(() => {
    void Widget.self.ready({ show: false }).catch(console.error);
    return nowPlayingState.retain();
  });
  const session = $derived(nowPlayingState.session);
  const timer = $derived(island.timer);
  let error = $state("");
  let mediaPending = $state(false);
  const pages = ["activity", "calendar", "pomodoro", "performance", "clipboard", "files"] as const;
  let selectedPage = $state<typeof pages[number] | null>(null);
  let receiving = $state(false);
  let visible = $state(!document.documentElement.hasAttribute("data-widget-hidden"));

  function transfer(paths: string[]) {
    popup.keepOpen();
    shelf.add(paths);
    selectedPage = "files";
  }

  onMount(() => {
    const stop = Widget.self.window.onDragDropEvent(({ payload }) => {
      receiving = payload.type === "enter" || payload.type === "over";
      if (receiving) popup.keepOpen();
      if (payload.type === "drop") transfer(uniquePaths(payload.paths));
    });
    const remove = Widget.self.onTrigger(({ customArgs }) => {
      const paths = uniquePaths(customArgs?.shelfPaths);
      if (paths.length) transfer(paths);
    });
    return () => { remove(); void stop.then(unlisten => unlisten()).catch(console.error); };
  });
  const page = $derived(selectedPage ?? (timer ? "pomodoro" : session ? "activity" : "calendar"));
  let selected = $state("");
  async function saveDate(value: string | null) {
    error = "";
    try { await island.setCountdown(value); } catch { error = $t("island.countdown_failed"); }
  }
  let pointerInside = $state(false);
  let outsideCapsule = $state(false);

  onMount(() => {
    const hidden = new MutationObserver(() => {
      visible = !document.documentElement.hasAttribute("data-widget-hidden");
      if (!visible) {
        receiving = false;
        pointerInside = false;
        popup.keepOpen();
      }
    });
    hidden.observe(document.documentElement, { attributes: true, attributeFilter: ["data-widget-hidden"] });
    return () => hidden.disconnect();
  });
  $effect(() => {
    const anchor = popup.anchor;
    outsideCapsule = false;
    if (!anchor) return;
    let live = true, moved = false;
    const stop = subscribe(MacUiEvent.GlobalMouseMove, ({ payload: [x, y] }) => {
      if (live) { moved = true; outsideCapsule = !containsPoint(anchor, x, y); }
    });
    void stop.then(() => invoke(MacUiCommand.GetMousePosition)).then(([x, y]) => {
      if (live && !moved) outsideCapsule = !containsPoint(anchor, x, y);
    }).catch(console.error);
    return () => { live = false; void stop.then(unlisten => unlisten()).catch(console.error); };
  });
  $effect(() => {
    if (!popup.anchor || !outsideCapsule || pointerInside) return;
    const timeout = setTimeout(() => { void Widget.self.hide().catch(console.error); }, 1200);
    return () => clearTimeout(timeout);
  });

  async function transport(command: MacUiCommand.MediaPrev | MacUiCommand.MediaNext | MacUiCommand.MediaTogglePlayPause) {
    if (!session || mediaPending) return;
    mediaPending = true; error = "";
    try { await invoke(command, { id: session.umid }); } catch { error = $t("island.media_failed"); }
    finally { mediaPending = false; }
  }
</script>

<div class="macui-std-popover mac-panel island-panel" role="dialog" tabindex="-1" aria-label={$t("island.title")}
  class:from-bottom={popup.fromBottom}
  style:--sheet-width={`${popup.shape?.width ?? 520}px`}
  style:--sheet-max-height={`${popup.shape?.maxHeight ?? 600}px`}
  style:--cap-width={`${popup.shape?.capsuleWidth ?? 140}px`}
  style:--cap-inset={popup.shape ? `${popup.shape.inset}px` : "calc((100% - var(--cap-width)) / 2)"}
  style:--cap-height={`${popup.shape?.capsuleHeight ?? 26}px`}
  style:--open-time={`${island.preferences?.duration ?? 320}ms`}
  style:--close-time={`${Math.min(185, (island.preferences?.duration ?? 320) / 2)}ms`}
  style:--open-ease={island.preferences?.spring === false ? "cubic-bezier(.2,.75,.22,1)" : "cubic-bezier(.2,.9,.25,1.08)"}
  onpointerenter={() => pointerInside = true} onpointerleave={() => pointerInside = false}
  onpointerdown={() => popup.keepOpen()} onkeydown={() => popup.keepOpen()}>
  <button class="island-cap" aria-label={$t("island.collapse")} onclick={() => Widget.self.hide()}>
    <Readout finished={$t(timer?.phase && timer.phase !== "focus" ? "island.break_finished" : "island.finished")} title={$t("island.title")} />
  </button>
  <div class="details">
  <nav aria-label={$t("island.title")}>
    {#each pages as tab}
      <button class:current={page === tab} aria-pressed={page === tab} onclick={() => selectedPage = tab}>{$t("island." + tab)}</button>
    {/each}
  </nav>
  {#if page === "activity"}
  <section class="media">
    <div class="art" aria-hidden="true">
      {#if session?.thumbnail}<img alt="" src={convertFileSrc(session.thumbnail)} />{:else}<Icon iconName="IoMusicalNotes" />{/if}
    </div>
    <div class="track">
      <small>{$t("island.now_playing")}</small>
      <strong>{session?.title || session?.owner.name || $t("island.no_media")}</strong>
      {#if session?.author}<span>{session.author}</span>{/if}
    </div>
  </section>
  {#if session}
    <div class="transport">
      <button disabled={mediaPending} aria-label={$t("island.previous")} onclick={() => transport(MacUiCommand.MediaPrev)}><Icon iconName="IoPlaySkipBack" /></button>
      <button disabled={mediaPending} aria-label={$t(session.playing ? "island.pause" : "island.play")} onclick={() => transport(MacUiCommand.MediaTogglePlayPause)}><Icon iconName={session.playing ? "IoPause" : "IoPlay"} /></button>
      <button disabled={mediaPending} aria-label={$t("island.next")} onclick={() => transport(MacUiCommand.MediaNext)}><Icon iconName="IoPlaySkipForward" /></button>
    </div>
  {/if}
  {:else if page === "pomodoro"}
    <Pomodoro onTimerChange={(action, minutes, phase) => {
      selectedPage = "pomodoro";
      return island.change(action, minutes, phase);
    }} />
  {:else if page === "performance"}
    <Performance />
  {:else if page === "clipboard"}
    {#if visible}<Clipboard {transfer} />{:else}<div class="clipboard-placeholder"></div>{/if}
  {:else if page === "files"}
    <FileShelf />
  {:else}
    <Calendar embedded onSelectDate={value => selected = value} />
    <div class="day-progress">
      <span>{$t("island.day_progress")}</span><span>{island.dayPercent}%</span>
      <progress max="100" value={island.dayPercent} aria-label={$t("island.day_progress")}></progress>
    </div>
    <section class="countdown">
      <div><small>{$t("island.countdown")}</small>
        {#if island.daysLeft !== null}
          <strong>{island.daysLeft === 0 ? $t("today") : $t(island.daysLeft > 0 ? "island.days_until" : "island.days_since", { n: String(Math.abs(island.daysLeft)) })}</strong>
          <small>{island.countdown}</small>
        {/if}
      </div>
      <button disabled={island.saving} onclick={() => saveDate(selected || island.today)}>{$t("island.use_date")}</button>
      {#if island.countdown}<button aria-label={$t("island.clear_date")} disabled={island.saving} onclick={() => saveDate(null)}><Icon iconName="IoClose" /></button>{/if}
    </section>
  {/if}
  {#if error}<p role="alert">{error}</p>{/if}
  {#if receiving}<div class="receiving">{$t("tray.drop")}</div>{/if}
  </div>
</div>
<style>
  :global(html:root:root) { opacity: 1; transition: none; }
  :global(#root) .macui-std-popover.mac-panel.island-panel {
    --mac-ink: #fff; --mac-secondary: #bcbcbc; --mac-card: #202020; --mac-line: #343434;
    --mac-hover: #282828; --mac-selected: #363636; --mac-accent: #b5d9c4;
    --cap-end: calc(100% - var(--cap-inset) - var(--cap-width));
    width: var(--sheet-width); max-width: none; max-height: var(--sheet-max-height); margin: 0; padding: 0; gap: 0;
    display: flex; flex-direction: column; box-sizing: border-box;
    background: #000; color: #fff; color-scheme: dark; border: 0; border-radius: 22px; box-shadow: none;
    overflow: hidden; clip-path: inset(0 round 22px);
    transition: clip-path var(--open-time) var(--open-ease);
  }
  :global(html[data-widget-hidden] #root) .macui-std-popover.island-panel {
    clip-path: inset(0 var(--cap-end) calc(100% - var(--cap-height)) var(--cap-inset) round 99px);
    pointer-events: none; transition: clip-path var(--close-time) ease-in;
  }
  :global(html[data-widget-hidden] #root) .macui-std-popover.island-panel.from-bottom {
    clip-path: inset(calc(100% - var(--cap-height)) var(--cap-end) 0 var(--cap-inset) round 99px);
  }
  :global(#root) .island-panel button.island-cap {
    flex: none; display: flex; align-items: center; justify-content: center; gap: 7px;
    width: var(--cap-width); height: var(--cap-height); margin-left: var(--cap-inset); padding: 0 12px;
    color: #fff; background: #000; border-radius: 99px; font: 600 12px/1.2 "Segoe UI", sans-serif;
  }
  .from-bottom .island-cap { order: 1; }
  .details { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; padding: 8px 16px 16px; overflow-y: auto; min-height: 0;
    transition: opacity var(--open-time) ease-out; }
  :global(html[data-widget-hidden]) .details { opacity: 0; transition-duration: 70ms; }
  .clipboard-placeholder { height: 210px; }
  .receiving { position: absolute; inset: 6px; display: grid; place-items: center; background: #10231df5; border: 2px dashed #a7e8cc; color: #a7e8cc; border-radius: 18px; pointer-events: none; }
  nav { display: flex; flex-wrap: wrap; gap: 3px; padding: 3px; background: #181818; border-radius: 12px; }
  nav button { flex: 1 0 auto; background: transparent; color: #bcbcbc; padding: 6px 9px; font-size: 12px; }
  nav button.current { background: #353535; color: #fff; }
  .day-progress { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 5px; font-size: 12px; color: var(--mac-secondary); }
  progress { width: 100%; height: 4px; border: 0; accent-color: #b5d9c4; }
  .countdown { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--mac-line); padding-top: 10px; }
  .countdown > div { display: grid; margin-right: auto; }
  @media (prefers-reduced-motion: reduce) {
    :global(html #root) .macui-std-popover.island-panel, .details { transition: none !important; }
  }
  .media, .transport { display: flex; align-items: center; gap: 10px; }
  .art { flex: none; width: 46px; height: 46px; display: grid; place-items: center; overflow: hidden;
    border-radius: 13px; color: #c5c5c5; background: #242424; font-size: 21px; }
  .art img { width: 100%; height: 100%; object-fit: cover; }
  .track { display: grid; min-width: 0; gap: 2px; }
  .track strong, .track span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .track span, small { color: var(--mac-secondary); font-size: 12px; }
  .transport { justify-content: center; }
  button { border: 0; color: inherit; background: var(--mac-card); border-radius: 10px; padding: 6px 10px; cursor: pointer; }
  .transport button { display: grid; place-items: center; min-width: 36px; height: 30px; }
  button:focus-visible { outline: 2px solid Highlight; }
  p { margin: 0; font-size: 12px; }
</style>
