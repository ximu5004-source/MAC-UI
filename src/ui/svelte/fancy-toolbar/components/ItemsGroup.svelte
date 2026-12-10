<script lang="ts">
  import type { ToolbarItem, ToolbarItem2 } from "@macui/lib/types";
  import { plugins } from "../state/items.svelte.ts";
  import { settingsState } from "../state/settings.svelte";
  import { islandId } from "../../dynamic-island/state.svelte";
  import SortableItem from "./SortableItem.svelte";

  interface Props {
    id: string;
    items: ToolbarItem2[];
    itemIndexById: Map<string, number>;
  }

  let { id, items, itemIndexById }: Props = $props();

  let entries = $derived.by(() => {
    const expanded: { pluginId?: string; index: number; item: ToolbarItem }[] = [];
    for (const entry of items) {
      if (typeof entry !== "string") {
        const index = itemIndexById.get(entry.id) ?? 0;
        expanded.push({ item: entry, index });
        continue;
      }

      const index = itemIndexById.get(entry) ?? 0;
      // Existing layouts often place the old date button next to the island.
      // Keep the saved layout intact so disabling or moving the island restores it.
      const islandIndex = itemIndexById.get("@macui/tb-dynamic-island");
      if ((entry === "@macui/tb-calendar-popup" || entry === "@default/date") &&
        settingsState.allByWidget[islandId]?.enabled !== false &&
        items.some(item => item === "@macui/tb-dynamic-island") && islandIndex !== undefined &&
        Math.abs(index - islandIndex) === 1) continue;
      const plugin = plugins.value.find((p) => p.id === entry);
      if (plugin) {
        expanded.push({
          item: { ...(plugin.plugin as ToolbarItem), id: plugin.id },
          pluginId: plugin.id,
          index,
        });
      }
    }
    return expanded;
  });
</script>

<div class="ft-bar-container ft-bar-{id}">
  {#each entries as entry (entry.item.id)}
    <SortableItem module={entry.item} index={entry.index} pluginId={entry.pluginId} />
  {/each}
</div>
