<script lang="ts">
  import { invoke, MacUiCommand } from "@macui/lib";
  import type { DockFolderEntry, WegItem } from "@macui/lib/types";
  import { onMount } from "svelte";
  import PathIcon from "libs/ui/svelte/components/Icon/PathIcon.svelte";
  import { t } from "../../i18n";
  import { getMenuForItem } from "../../generalMenu";
  import { triggerPreviewWidget } from "../../previewWidget";
  import { settingsState } from "../../state/settings.svelte";
  import DockFileIcon from "./DockFileIcon.svelte";
  import { fileName } from "../../../dynamic-island/shelf";
  import { folderOptions, optionsChanged, sortedFolder } from "../../folderOptions";

  let { item }: { item: Extract<WegItem, { type: "Folder" }> } = $props();
  let failed = $state(false);
  const label = $derived(failed ? $t("taskbar_menu.folder_failed") : fileName(item.path));
  let revision = $state(0);
  let stack = $state.raw<DockFolderEntry[]>([]);

  onMount(() => {
    const refresh = (event: Event) => {
      if (event instanceof StorageEvent && !event.key?.startsWith("macui.dock.")) return;
      revision++;
    };
    window.addEventListener(optionsChanged, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(optionsChanged, refresh);
      window.removeEventListener("storage", refresh);
    };
  });

  $effect(() => {
    revision;
    const { path } = item;
    const options = folderOptions(path);
    if (options.display === "folder") {
      stack = [];
      return;
    }
    let active = true;
    void invoke(MacUiCommand.WegReadFolder, { path }).then(files => {
      if (active) stack = sortedFolder(files, options.sort).slice(0, 3);
    }).catch(() => { if (active) stack = []; });
    return () => { active = false; };
  });

  function menu(event: MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    void invoke(MacUiCommand.TriggerContextMenu, {
      menu: { ...getMenuForItem($t, item), alignX: settingsState.popupAlignX, alignY: settingsState.popupAlignY },
      forwardTo: null,
    });
  }
</script>

<div class="weg-item-overlay">
  <button class="weg-item" data-tooltip={label} data-dismiss-tooltip-on-click aria-label={label}
    data-tooltip-origin-y={settingsState.tooltipOrigin.y} data-tooltip-origin-x={settingsState.tooltipOrigin.x}
    data-tooltip-align-x={settingsState.popupAlignX} data-tooltip-align-y={settingsState.popupAlignY}
    oncontextmenu={menu}
    onclick={event => {
      if (event.ctrlKey) return menu(event);
      failed = false;
      revision++;
      void triggerPreviewWidget(event.currentTarget, [], undefined, item).catch(() => failed = true);
    }}>
    <span class="weg-item-icon folder-tile" class:stack={stack.length > 0}>
      {#if stack.length}
        {#each stack as entry (entry.path)}
          <span><DockFileIcon {entry} /></span>
        {/each}
      {:else}
        <span><PathIcon path={item.path} folder /></span>
      {/if}
    </span>
  </button>
</div>
<style>
  button { border: none; cursor: pointer; }
  .folder-tile {
    position: relative;
    display: block;
    isolation: isolate;
    pointer-events: none;
  }
  .folder-tile::before {
    content: "";
    position: absolute;
    inset: 2.35%;
    border-radius: 23%;
    background: linear-gradient(#f9fcff, #dce8f5);
    box-shadow: inset 0 1px 1px #fffc, 0 1px 2px #0c284629;
  }
  .folder-tile > span {
    position: absolute;
    inset: 23% 13% 3%;
    z-index: 3;
    filter: drop-shadow(0 -1px .5px #ffffffa8) drop-shadow(0 1px 1px #0b396064);
  }
  .folder-tile > span:only-child { inset: 9%; filter: drop-shadow(0 1px 1px #1268b333); }
  .stack > span:nth-child(2) {
    inset: 12% 24% 20% 8%;
    z-index: 2;
    transform: rotate(-12deg);
    filter: brightness(.87) drop-shadow(0 -1px .5px #fffb) drop-shadow(0 1px 1px #16548680);
  }
  .stack > span:nth-child(3) {
    inset: 4% 8% 32% 28%;
    z-index: 1;
    transform: rotate(9deg);
    filter: brightness(.74) drop-shadow(0 1px 1px #19456870);
  }
</style>
