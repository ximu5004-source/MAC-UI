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
    {#if stack.length}
      <span class="weg-item-icon stack">
        {#each stack as entry, i (entry.path)}
          <span style:--level={i}><DockFileIcon {entry} /></span>
        {/each}
      </span>
    {:else}
      <PathIcon path={item.path} folder class="weg-item-icon" />
    {/if}
  </button>
</div>
<style>
  button { border: none; cursor: pointer; }
  .stack { position: relative; pointer-events: none; }
  .stack > span {
    position: absolute; inset: 10% 5% 0;
    z-index: calc(3 - var(--level)); filter: drop-shadow(0 1px 1px #0005);
    transform: translateY(calc(-9% * var(--level))) scale(calc(1 - .07 * var(--level)));
  }
</style>
