<script lang="ts">
  import { invoke, MacUiCommand } from "@macui/lib";
  import type { DockFolderEntry } from "@macui/lib/types";
  import PathIcon from "libs/ui/svelte/components/Icon/PathIcon.svelte";

  let { entry }: { entry: DockFolderEntry } = $props();
  let src = $state<string | null>(null);

  function thumbnail(node: HTMLElement) {
    const { path, directory, modifiedMs } = entry;
    src = null;
    if (directory || !/\.(png|jpe?g|webp|gif|bmp|heic|avif|tiff?)$/i.test(path)) return;

    let active = true;
    const observer = new IntersectionObserver(([item]) => {
      if (!item?.isIntersecting || !active) return;
      observer.disconnect();
      void invoke(MacUiCommand.WegFolderThumbnail, { path }).then(data => {
        if (active && data && modifiedMs === entry.modifiedMs) src = "data:image/webp;base64," + data;
      }).catch(() => { /* Keep the Shell icon when no thumbnail provider is available. */ });
    });
    observer.observe(node);
    return () => { active = false; observer.disconnect(); };
  }
</script>

<span {@attach thumbnail} aria-hidden="true">
  {#if src}
    <img {src} alt="" draggable="false" onerror={() => src = null} />
  {:else}
    <PathIcon path={entry.path} folder={entry.directory} />
  {/if}
</span>

<style>
  span, img { display: block; width: 100%; height: 100%; }
  img { object-fit: contain; border-radius: 4px; filter: drop-shadow(0 1px 1px #0003); }
</style>
