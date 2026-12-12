<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { emit, listen } from "@tauri-apps/api/event";
  import { Widget } from "@macui/lib";
  import { FancyToolbarSide } from "@macui/lib/types";
  import { settingsState } from "../state/settings.svelte";
  import { systemState } from "../state/system.svelte";
  import Readout from "../../dynamic-island/Readout.svelte";
  import { anchorRequest, type AnchorRequest } from "../../dynamic-island/anchor";
  import type { createSortable } from "@dnd-kit/svelte/sortable";
  import { island, islandId } from "../../dynamic-island/state.svelte";
  import { nowPlayingState } from "../modules/now-playing/state.svelte";
  import { triggerWidget } from "../actionEvaluator";
  import { isPrimaryToolbarClick } from "../activation";
  import { t } from "../i18n";
  let { id, sortable, style, oncontextmenu }: {
    id: string; sortable?: ReturnType<typeof createSortable> | null; style?: string | null;
    oncontextmenu: (event: MouseEvent) => void;
  } = $props();
  const noop = () => {};
  let capsule: HTMLButtonElement;
  let receiving = $state(false);
  function origin() {
    const monitor = systemState.currentMonitor;
    const toolbar = settingsState.widgetRect;
    const box = capsule.getBoundingClientRect();
    const scale = monitor.scaleFactor;
    return {
      capsule: {
        left: toolbar.left + Math.round(box.left * scale), right: toolbar.left + Math.round(box.right * scale),
        top: toolbar.top + Math.round(box.top * scale), bottom: toolbar.top + Math.round(box.bottom * scale),
      },
      monitor: monitor.rect, scale, bottom: settingsState.position === FancyToolbarSide.Bottom,
    };
  }
  function open(activation: "click" | "hover") {
    triggerWidget(islandId, id, { islandOrigin: origin() }, activation);
  }
  onMount(() => {
    const release = nowPlayingState.retain();
    const drop = Widget.self.window.onDragDropEvent(({ payload }) => {
      if (payload.type === "leave" || !capsule?.isConnected || document.getElementById(id) !== capsule) {
        receiving = false;
        return;
      }
      const box = capsule.getBoundingClientRect();
      const x = payload.position.x / devicePixelRatio;
      const y = payload.position.y / devicePixelRatio;
      const over = x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
      receiving = over && payload.type !== "drop";
      if (over && payload.type === "drop") {
        cancelHover();
        triggerWidget(islandId, id, { islandOrigin: origin(), shelfPaths: payload.paths }, "drop");
      }
    });
    const stop = listen<AnchorRequest>(anchorRequest, ({ payload: { x, y, token } }) => {
      if (!capsule?.isConnected || document.getElementById(id) !== capsule) return;
      const source = origin();
      const { left, right, top, bottom } = source.monitor;
      if (x >= left && x < right && y >= top && y < bottom)
        void emit(`macui::island-anchor-${token}`, source).catch(console.error);
    });
    return () => {
      release();
      void drop.then(unlisten => unlisten()).catch(console.error);
      void stop.then(unlisten => unlisten()).catch(console.error);
    };
  });
  let pending: ReturnType<typeof setTimeout> | undefined;
  function cancelHover() { clearTimeout(pending); }
  onDestroy(cancelHover);
  function hover(event: PointerEvent) {
    cancelHover();
    if (event.pointerType !== "mouse" || event.buttons || !island.preferences?.hover) return;
    pending = setTimeout(() => {
      if (!sortable?.isDragging && island.preferences?.hover)
        open("hover");
    }, island.preferences.delay);
  }
</script>

<button bind:this={capsule} {id} {style} {oncontextmenu} class:receiving {@attach sortable?.attach ?? noop}
  data-plugin-id="@macui/tb-dynamic-island" class="dynamic-island"
  title={$t("island.title")} aria-label={[$t("island.title"), island.localDate, island.localTime].join(" · ")}
  aria-haspopup="dialog" onpointerenter={hover} onpointerleave={cancelHover} onpointerdown={cancelHover} onpointercancel={cancelHover}
  onclick={event => { cancelHover(); event.stopPropagation(); if (isPrimaryToolbarClick(event, sortable?.isDragging)) open("click"); }}>
  <Readout finished={$t(island.timer && island.timer.phase !== "focus" ? "island.break_finished" : "island.finished")} title={$t("island.title")} />
</button>

<style>
  .dynamic-island {
    display: inline-flex; align-items: center; justify-content: center; gap: 7px; box-sizing: border-box;
    max-width: min(260px, 42vw); height: min(26px, var(--config-height, 26px)); padding: 0 12px;
    background: #000; color: #fff; border: 0; border-radius: 99px; box-shadow: none; text-shadow: none;
    font: 600 12px/1.2 "Segoe UI", sans-serif; cursor: pointer;
  }
  .dynamic-island:focus-visible { outline: 2px solid Highlight; }
  .dynamic-island.receiving { box-shadow: inset 0 0 0 2px #a7e8cc; color: #a7e8cc; }
</style>
