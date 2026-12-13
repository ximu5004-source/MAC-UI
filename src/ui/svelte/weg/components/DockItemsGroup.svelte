<script lang="ts">
  import type { SwItem } from "../types.ts";
  import DraggableItem from "./DraggableItem.svelte";
  import WegItemSwitch from "./WegItemSwitch.svelte";
  import { followsDockDivider, isFixedItem } from "../fixedItems";
  import { t } from "../i18n/index.ts";
  import { settingsState } from "../state/settings.svelte.ts";

  interface Props {
    id: string;
    items: SwItem[];
    itemIndexById: Map<string, number>;
    openMenu?: (event: MouseEvent) => void;
  }

  let { id, items, itemIndexById, openMenu }: Props = $props();
  const menuBefore = $derived(openMenu && items.find(followsDockDivider)?.id);
</script>

<div class="weg-items-{id}">
  {#each items as item (item.id)}
    {#if item.id === menuBefore}
      <button
        type="button"
        class="dock-menu-handle"
        aria-haspopup="menu"
        aria-label={$t("taskbar_menu.open_menu")}
        data-tooltip={$t("taskbar_menu.menu_hint")}
        data-dismiss-tooltip-on-click
        data-tooltip-origin-y={settingsState.tooltipOrigin.y}
        data-tooltip-origin-x={settingsState.tooltipOrigin.x}
        data-tooltip-align-x={settingsState.popupAlignX}
        data-tooltip-align-y={settingsState.popupAlignY}
        onclick={openMenu}
      ></button>
    {/if}
    {#if isFixedItem(item)}
      <div class="weg-item-drag-container" data-item-id={item.id}>
        <WegItemSwitch {item} />
      </div>
    {:else}
      <DraggableItem {item} index={itemIndexById.get(item.id) ?? 0}>
        <WegItemSwitch {item} />
      </DraggableItem>
    {/if}
  {/each}
</div>
