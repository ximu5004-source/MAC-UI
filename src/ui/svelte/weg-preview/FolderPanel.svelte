<script lang="ts">
  import { onMount, tick } from "svelte";
  import { invoke, MacUiCommand, Widget } from "@macui/lib";
  import type { DockFolderEntry, MacUiWegSide } from "@macui/lib/types";
  import { Icon } from "libs/ui/svelte/components/Icon";
  import DockFileIcon from "../weg/components/items/DockFileIcon.svelte";
  import { t } from "libs/ui/svelte/utils/i18n";
  import { fileName } from "../dynamic-island/shelf";

  import { folderView, sortedFolder, type FolderOptions } from "../weg/folderOptions";

  let { root, side, options }: { root: string; side: MacUiWegSide; options: FolderOptions } = $props();
  let searching = $state(false);
  let search = $state<HTMLInputElement>();
  let folders = $state<string[]>([]);
  const path = $derived(folders.at(-1) ?? root);
  let entries = $state.raw<DockFolderEntry[]>([]);
  let loading = $state(true);
  let error = $state("");
  let query = $state("");
  let revision = $state(0);
  let limit = $state(48);
  const fanPitch = 56;
  let fanOffset = $state(0);
  let list: HTMLDivElement;
  let screenWidth = $state(screen.availWidth);
  let screenHeight = $state(screen.availHeight);
  const mode = $derived(folderView(options.view, entries.length, side));
  const pending = $derived(loading && options.view === "auto");
  const sorted = $derived(sortedFolder(entries, options.sort));
  const filtered = $derived(query ? sorted.filter(entry =>
    entry.name.toLowerCase().includes(query.trim().toLowerCase())) : sorted);

  onMount(() => {
    const resize = () => { screenWidth = screen.availWidth; screenHeight = screen.availHeight; };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  });

  $effect(() => {
    const current = path;
    revision;
    let active = true;
    error = "";
    loading = true;
    entries = [];
    searching = false;
    query = "";
    void invoke(MacUiCommand.WegReadFolder, { path: current }).then(files => {
      if (active) entries = files;
    }).catch(() => {
      if (active) error = $t("folder.unavailable");
    }).finally(() => { if (active) loading = false; });
    return () => { active = false; };
  });

  $effect(() => {
    query;
    mode;
    path;
    limit = 48;
    fanOffset = 0;
    if (list) list.scrollTop = 0;
  });

  function onScroll() {
    const distance = Math.abs(list.scrollTop);
    if (mode === "fan") fanOffset = distance / fanPitch;
    if (limit < filtered.length && list.scrollHeight - list.clientHeight - distance < 96) {
      limit += 48;
    }
  }

  function keyboard(event: KeyboardEvent) {
    if (event.isComposing || event.altKey || event.metaKey) return;
    if (event.key === "Escape") {
      if (searching) {
        searching = false;
        query = "";
      } else {
        void Widget.self.hide();
      }
    } else if (event.ctrlKey && event.key.toLowerCase() === "f") {
      searching = true;
      void tick().then(() => search?.focus());
    } else if (event.key === "F5") {
      revision++;
    } else if (!searching && event.key === "Backspace" && folders.length) {
      folders.pop();
    } else {
      return;
    }
    event.preventDefault();
  }

  async function open(target: string) {
    try {
      await invoke(MacUiCommand.OpenFile, { path: target });
      await Widget.self.hide();
    } catch { error = $t("folder.failed"); }
  }
</script>

<svelte:window onkeydown={keyboard} />

<section class="folder macui-std-popover" class:mac-frosted-surface={mode !== "fan" && !pending}
  class:pending data-view={mode} data-side={side} aria-label={path}
  style:--max-w={Math.max(200, screenWidth - 44) + "px"}
  style:--max-h={Math.max(165, screenHeight - 126) + "px"}>
  {#if mode === "grid" || folders.length}
    <header>
      {#if folders.length}
        <button class="back" title={$t("folder.back")} aria-label={$t("folder.back")} onclick={() => folders.pop()}>
          <Icon iconName="TbChevronLeft" />
        </button>
      {/if}
      <strong title={path}>{fileName(path)}</strong>
      {#if mode === "grid"}
        <button class="open" onclick={() => open(path)}>{$t("folder.explorer")}</button>
      {/if}
    </header>
  {/if}
  {#if searching}
    <input type="search" bind:this={search} bind:value={query} placeholder={$t("folder.search")} aria-label={$t("folder.search")} />
  {/if}
  {#if error}<div class="notice" role="alert">{error}</div>{/if}
  <div class="files" bind:this={list} onscroll={onScroll} role="group" aria-label={$t("folder.count", { n: String(filtered.length) })}
    style:--fan-pitch={fanPitch + "px"} style:--fan-offset={fanOffset}>
    {#each filtered.slice(0, limit) as entry, i (entry.path)}
      <button class="file" title={entry.name} aria-label={entry.name}
        style:--delay={Math.min(i, 7) * 16 + "ms"}
        style:--index={i}
        style:--step={Math.min(i + 1, 8)}
        onclick={() => entry.directory ? folders.push(entry.path) : open(entry.path)}>
        <span class="art"><DockFileIcon {entry} /></span>
        <span class="name">{entry.name}</span>
        {#if mode === "list" && entry.directory}<Icon iconName="TbChevronRight" />{/if}
      </button>
    {:else}
      {#if !error}
        <div class="notice">{$t(loading ? "folder.loading" : query ? "folder.no_results" : "folder.empty")}</div>
      {/if}
    {/each}
    {#if mode !== "grid"}
      <button class="file explorer" style:--index={Math.min(filtered.length, limit)}
        style:--step={Math.min(filtered.length + 1, 8)} style:--delay={Math.min(filtered.length, 7) * 16 + "ms"}
        onclick={() => open(path)}>
        <span class="art"><Icon iconName="TbArrowUpRight" /></span>
        <span class="name">{$t("folder.explorer")}</span>
      </button>
    {/if}
  </div>
</section>

<style>
  :global(html:has(#root > section.folder)), :global(#root:has(> section.folder)),
  :global(body:has(> #root > section.folder)) { background: transparent; overflow: hidden; }
  .folder {
    --surface: rgb(245 248 253 / 94%);
    --ink: #152438;
    --secondary: #526475;
    --hover: #337dda20;
    --line: #728ba32e;
    --origin: 50% 100%;
    display: flex; flex-direction: column; gap: 10px;
    box-sizing: border-box; width: min(524px, var(--max-w)); max-height: min(554px, var(--max-h));
    margin: 0; overflow: hidden; color-scheme: light dark;
    padding: 14px; color: var(--ink); font: 13px/1.4 "Segoe UI", sans-serif;
    border-radius: 25px; border: 0; background: transparent; box-shadow: none;
    transform-origin: var(--origin);
  }
  .folder.mac-frosted-surface {
    --ink: light-dark(#101923, #fff);
    --secondary: color-mix(in srgb, var(--ink) 78%, transparent);
    --line: color-mix(in srgb, var(--ink) 16%, transparent);
    --hover: color-mix(in srgb, var(--ink) 11%, transparent);
    background: var(--mac-glass-surface);
  }
  .folder.pending { visibility: hidden; }
  .folder[data-side="Left"] { --origin: 0 50%; }
  .folder[data-side="Right"] { --origin: 100% 50%; }
  .folder[data-side="Top"] { --origin: 50% 0; }
  .folder[data-view="list"] { width: min(318px, var(--max-w)); padding: 6px; border-radius: 16px; gap: 5px; }
  header, button { display: flex; align-items: center; gap: 5px; }
  header { min-height: 30px; padding: 0 5px; }
  header strong { flex: 1; min-width: 0; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  button { background: transparent; border: 0; font: inherit; color: inherit; cursor: pointer; border-radius: 11px; padding: 7px; }
  button:hover { background: var(--hover); }
  button:focus-visible, input:focus-visible { outline: 2px solid #468ef0; outline-offset: -2px; }
  header .open { padding: 4px 9px; font-size: 12px; background: var(--hover); border-radius: 100px; }
  header .open:hover { background: #287adf; color: white; }
  input { background: var(--surface); border: 1px solid var(--line); color: inherit; padding: 6px 11px; border-radius: 12px; }
  input::placeholder { color: var(--secondary); }
  .files {
    display: grid; grid-template-columns: repeat(auto-fill,minmax(92px,1fr));
    overflow: hidden auto; min-height: 0; gap: 4px; align-content: start;
    scrollbar-width: thin; scrollbar-color: rgb(126 143 164 / 58%) transparent;
  }
  [data-view="grid"] .files { max-height: 388px; }
  .file { min-width: 0; flex-direction: column; gap: 8px; }
  .art { display: block; flex: none; width: 46px; height: 46px; overflow: clip; }
  .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; font-size: 12px; }
  [data-view="grid"] .file {
    display: grid; grid-template: 46px 32px / minmax(0, 1fr); justify-items: center;
    padding: 5px 4px 3px; align-items: start;
  }
  [data-view="grid"] .name {
    display: -webkit-box; line-clamp: 2; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    line-height: 16px; white-space: normal; overflow-wrap: anywhere; text-align: center;
  }
  .notice { grid-column: 1/-1; text-align: center; padding: 22px 6px; color: var(--secondary); }
  .folder:not([data-view="grid"]) .files { display: flex; flex-direction: column; }
  .folder:not([data-view="grid"]) .file { flex: none; flex-direction: row; gap: 10px; }
  [data-view="list"] .files { gap: 1px; }
  [data-view="list"] .file { padding: 5px 10px; border-radius: 9px; }
  [data-view="list"] .art { width: 20px; height: 20px; }
  [data-view="list"] .name { flex: 1; text-align: left; font-size: 13px; }
  [data-view="list"] .explorer { margin-top: 4px; border-top: 1px solid var(--line); }
  [data-view="list"] .file:hover { color: white; background: #2478e7; }
  .explorer .art { display: grid; place-items: center; font-size: 17px; }
  .folder[data-view="fan"] {
    --header-space: 0px;
    --search-space: 0px;
    width: min(398px,var(--max-w)); max-height: var(--max-h);
    background: transparent; border: none; box-shadow: none; padding: 4px; gap: 6px;
    backdrop-filter: none;
  }
  [data-view="fan"]:has(> header) { --header-space: 46px; }
  [data-view="fan"]:has(> input) { --search-space: 38px; }
  [data-view="fan"] header { height: 40px; box-sizing: border-box; }
  [data-view="fan"] input { height: 32px; box-sizing: border-box; }
  .folder[data-view="fan"] .files {
    --available: calc(var(--max-h) - 8px - var(--header-space) - var(--search-space));
    max-height: min(calc(9 * var(--fan-pitch)), round(down, var(--available), var(--fan-pitch)));
    box-sizing: border-box;
    gap: 0;
    scrollbar-width: none;
    scroll-snap-type: y mandatory;
    overscroll-behavior: contain;
    overflow-anchor: none;
  }
  [data-view="fan"] :is(.notice,header) {
    align-self: center; max-width: 92%; background: var(--surface); border-radius: 18px; padding: 5px 9px;
  }
  .folder[data-view="fan"] .file {
    /* Keep the curve attached to the visible rows as the contents scroll. */
    --row: clamp(0, var(--index) - var(--fan-offset), 9);
    --bend: calc(1.25px * var(--row) * var(--row));
    height: var(--fan-pitch); box-sizing: border-box;
    flex-direction: row-reverse; align-self: flex-end;
    margin-right: max(0px, calc(50% - 29px - var(--bend)));
    max-width: calc(50% + 29px + var(--bend)); padding: 2px 5px;
  }
  .folder[data-view="fan"]:is([data-side="Left"], [data-side="Right"]) .file {
    max-width: calc(100% - var(--bend));
    margin-right: var(--bend);
    --rise: -56px;
    --offset: var(--bend);
  }
  .folder[data-view="fan"][data-side="Left"] .file {
    flex-direction: row;
    align-self: flex-start;
    margin: 0 0 0 var(--bend);
    --offset: calc(-1 * var(--bend));
  }
  [data-view="fan"] .art {
    width: 48px; height: 48px; filter: drop-shadow(0 2px 2px #0004);
  }
  [data-view="fan"] .name {
    background: var(--surface); padding: 5px 11px; border-radius: 13px;
    box-shadow: 0 1px 5px #0003; min-width: 0; font-size: 13px;
  }
  [data-view="fan"] .explorer .art {
    border-radius: 50%; background: var(--surface); font-size: 26px;
    border: 1px solid #ffffff55; box-sizing: border-box;
  }
  [data-view="fan"] .file:hover { background: transparent; }
  [data-view="fan"] .file:hover .name { background: #287adf; color: white; }
  [data-view="fan"][data-side="Bottom"] .files { flex-direction: column-reverse; }
  [data-view="fan"] .file:not(.explorer) { scroll-snap-align: start; }
  [data-view="fan"][data-side="Bottom"] .file:not(.explorer) { scroll-snap-align: end; }
  :global(html[data-color-scheme="dark"]) .folder {
    --surface: rgb(32 38 47 / 95%); --ink: #f4f7fd; --secondary: #b4c2cf; --hover: #ffffff18;
  }
  @media (prefers-reduced-motion: no-preference) {
    .folder.mac-frosted-surface {
      transition: transform .28s cubic-bezier(.2,.82,.26,1), opacity .15s ease;
    }
    @starting-style {
      .folder.mac-frosted-surface { opacity: 0; transform: scale(.42); }
    }
    :global(html[data-widget-hidden]) .folder { opacity: 0; transform: scale(.42); transition-duration: .15s; }
    :global(html:not([data-widget-hidden])) [data-view="fan"] .file {
      animation: unfurl .31s var(--delay) cubic-bezier(.2,.8,.28,1) backwards;
    }
    [data-side="Top"] .file { --rise: -56px; }
    @keyframes unfurl {
      from { opacity: 0; transform: translate(var(--offset, calc(-1 * var(--bend))),calc(var(--rise, 56px) * var(--step))) scale(.62); }
    }
  }
</style>
