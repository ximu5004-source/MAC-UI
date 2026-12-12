<script lang="ts">
  import FileIcon from "./FileIcon.svelte";
  import Icon from "./Icon.svelte";
  import SpecificIcon from "./SpecificIcon.svelte";

  let { path, folder = false, class: className = "" }: {
    path: string; folder?: boolean; class?: string;
  } = $props();
  const picture = $derived(/\.(png|jpe?g|gif|webp|heic|bmp|svg)$/i.test(path));
</script>

<span class="path-art {className}" aria-hidden="true">
  {#if folder}
    <SpecificIcon name="@macui/weg::folder" />
  {:else}
    <FileIcon {path} umid={null} lazy />
  {/if}
  <span class="fallback" class:folder class:picture>
    <Icon iconName={folder ? "TbFolderFilled" : picture ? "TbPhoto" : "TbFileText"} />
  </span>
</span>

<style>
  .path-art {
    display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center; width: 100%; height: 100%; container-type: size; overflow: clip;
  }
  .path-art > :global(figure) {
    min-width: 0; min-height: 0; width: 100%; height: 100%; grid-area: 1 / 1; margin: 0;
  }
  .path-art :global(figure > img) { display: block; width: 100%; height: 100%; object-fit: contain; }
  .fallback { display: none; grid-area: 1 / 1; font-size: 80cqmin; color: #729ee5; }
  .fallback.folder { color: #46b9fa; font-size: 100cqmin; }
  .fallback.picture { color: #67c9ae; }
  .path-art:has(:global(img:is([src=""],:not([src])))) > :global(figure) { visibility: hidden; }
  .path-art:has(:global(img:is([src=""],:not([src])))) .fallback { display: grid; place-items: center; }
</style>
