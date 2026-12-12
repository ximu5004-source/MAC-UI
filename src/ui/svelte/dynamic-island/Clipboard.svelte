<script lang="ts">
  import { onMount } from "svelte";
  import { invoke, MacUiCommand, MacUiEvent, subscribe } from "@macui/lib";
  import type { ClipboardPreview } from "@macui/lib/types";
  import { Icon } from "libs/ui/svelte/components/Icon";
  import { t } from "libs/ui/svelte/utils/i18n";
  import { fileName } from "./shelf";

  let { transfer }: { transfer: (paths: string[]) => void } = $props();
  let items = $state.raw<ClipboardPreview[] | null>(null);
  let query = $state("");
  let message = $state("");
  let confirming = $state(false);
  let busy = $state(false);
  let request = 0;
  const results = $derived((items ?? []).filter(item =>
    [item.text, item.source, ...item.files].join(" ").toLowerCase().includes(query.trim().toLowerCase())
  ));

  async function refresh() {
    const token = ++request;
    try {
      const next = await invoke(MacUiCommand.ClipboardList);
      if (token === request) items = next;
    } catch {
      if (token === request) message = $t("tray.failed");
    }
  }

  onMount(() => {
    let active = true;
    const stop = subscribe(MacUiEvent.ClipboardHistoryChanged, () => { if (active) void refresh(); });
    void stop.then(() => { if (active) void refresh(); }).catch(() => { message = $t("tray.failed"); });
    return () => {
      active = false;
      request++;
      void stop.then(unlisten => unlisten()).catch(console.error);
    };
  });

  async function perform(action: () => Promise<void>, feedback = "") {
    if (busy) return;
    busy = true;
    confirming = false;
    message = "";
    try {
      await action();
      message = feedback;
      await refresh();
    } catch { message = $t("tray.failed"); }
    finally { busy = false; }
  }
</script>

<section class="tools" aria-label={$t("island.clipboard")}>
  <div class="actions">
    <input type="search" bind:value={query} placeholder={$t("tray.search")} aria-label={$t("tray.search")} />
    {#if confirming}
      <button onclick={() => confirming = false}>{$t("tray.cancel")}</button>
      <button class="danger" onclick={() => perform(() => invoke(MacUiCommand.ClipboardClearHistory))}>{$t("tray.clear_unpinned")}</button>
    {:else}
      <button disabled={!items?.some(item => !item.pinned)} onclick={() => confirming = true}>{$t("tray.clear")}</button>
    {/if}
  </div>
  <div class="rows">
    {#each results as item (item.id)}
      {@const pinLabel = $t(item.pinned ? "tray.unpin" : "tray.pin")}
      <div class="row">
        <button class="main" title={$t("tray.copy")} onclick={() => perform(() => invoke(MacUiCommand.ClipboardSetContent, { id: item.id }), $t("tray.copied"))}>
          <span class="symbol">
            {#if item.thumbnail}<img alt="" src={"data:image/webp;base64," + item.thumbnail} />
            {:else}<Icon iconName={item.files.length ? "TbFiles" : item.image ? "TbPhoto" : "TbAlignLeft"} />{/if}
          </span>
          <span class="caption">
            <strong>{item.files.length ? item.files.map(fileName).join(" · ") : item.text || $t(item.image ? "tray.image" : "tray.rich")}</strong>
            <small>{item.source || $t("island.clipboard")} · {new Date(item.timestamp).toLocaleString()}</small>
          </span>
        </button>
        {#if item.files.length}
          <button title={$t("tray.to_shelf")} aria-label={$t("tray.to_shelf")} onclick={() => transfer(item.files)}><Icon iconName="TbInbox" /></button>
        {/if}
        <button class:active={item.pinned} title={pinLabel} aria-label={pinLabel}
          onclick={() => perform(() => item.pinned ? invoke(MacUiCommand.ClipboardUnpinEntry, { id: item.id }) : invoke(MacUiCommand.ClipboardPinEntry, { id: item.id }))}>
          <Icon iconName={item.pinned ? "RiPushpinFill" : "RiPushpinLine"} />
        </button>
        <button title={$t("tray.delete")} aria-label={$t("tray.delete")} onclick={() => perform(() => invoke(MacUiCommand.ClipboardDeleteEntry, { id: item.id }))}><Icon iconName="TbX" /></button>
      </div>
    {:else}
      <div class="empty"><Icon iconName="TbClipboard" />{message || $t(!items ? "tray.loading" : query ? "tray.no_results" : "tray.empty_history")}</div>
    {/each}
  </div>
  <small role="status">{message || $t("tray.copy_hint")}</small>
</section>
