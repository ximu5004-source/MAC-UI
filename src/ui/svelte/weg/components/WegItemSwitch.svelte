<script lang="ts">
  import type { WegPluginItem as WegPluginPayload } from "@macui/lib/types";
  import type { SwItem } from "../types.ts";
  import { plugins } from "../state/getters.svelte.ts";
  import UserApplication from "./items/UserApplication.svelte";
  import Separator from "./items/Separator.svelte";
  import PluginItem from "./items/PluginItem.svelte";
  import FolderItem from "./items/FolderItem.svelte";

  interface Props {
    item: SwItem;
    isOverlay?: boolean;
  }

  let { item, isOverlay = false }: Props = $props();

  const pluginPayload = $derived(
    item.type === "Plugin"
      ? (plugins.value.find((p) => p.id === item.plugin)?.plugin as WegPluginPayload | undefined)
      : undefined,
  );
</script>

{#if item.type === "AppOrFile"}
  <UserApplication {item} {isOverlay} />
{:else if item.type === "Folder"}
  <FolderItem {item} />
{:else if item.type === "Separator"}
  <Separator {item} />
{:else if item.type === "Plugin"}
  {#if pluginPayload}
    <PluginItem {item} payload={pluginPayload} />
  {/if}
{/if}
