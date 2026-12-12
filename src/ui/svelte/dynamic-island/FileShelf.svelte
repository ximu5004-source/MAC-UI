<script lang="ts">
  import { invoke, MacUiCommand } from "@macui/lib";
  import { dialog } from "@macui/lib/tauri";
  import { Icon } from "libs/ui/svelte/components/Icon";
  import PathIcon from "libs/ui/svelte/components/Icon/PathIcon.svelte";
  import { t } from "libs/ui/svelte/utils/i18n";
  import { fileName } from "./shelf";
  import { shelf } from "./shelf.svelte";

  let message = $state("");
  let confirming = $state(false);
  let dragging = false;

  async function pick() {
    try {
      const paths = await dialog.open({ multiple: true, title: $t("tray.add") });
      if (paths?.length) {
        shelf.add(paths);
        message = "";
      }
    } catch { message = $t("tray.failed"); }
  }

  async function copy(paths: string[]) {
    try {
      await invoke(MacUiCommand.ClipboardCopyFiles, { paths });
      message = $t("tray.copied_files");
    } catch { message = $t("tray.missing"); }
  }

  async function drag(event: DragEvent, path: string) {
    event.preventDefault();
    if (dragging) return;
    dragging = true;
    try { await invoke(MacUiCommand.DragFile, { path }); }
    catch { message = $t("tray.missing"); }
    finally { dragging = false; }
  }

  async function open(path: string) {
    try { await invoke(MacUiCommand.OpenFile, { path }); }
    catch { message = $t("tray.missing"); }
  }
</script>

<section class="tools" aria-label={$t("island.files")}>
  <div class="actions">
    <button class="primary" onclick={pick}><Icon iconName="TbPlus" />{$t("tray.add")}</button>
    {#if shelf.files.length}
      <button onclick={() => copy(shelf.files)}>{$t("tray.copy_all", { n: String(shelf.files.length) })}</button>
      {#if confirming}
        <button onclick={() => confirming = false}>{$t("tray.cancel")}</button>
        <button class="danger" onclick={() => { shelf.clear(); confirming = false; message = ""; }}>{$t("tray.confirm")}</button>
      {:else}
        <button onclick={() => confirming = true}>{$t("tray.clear")}</button>
      {/if}
    {/if}
  </div>
  <div class="rows">
    {#each shelf.files as path (path)}
      <div class="row">
        <button class="main" draggable="true" ondragstart={event => drag(event, path)} onclick={() => open(path)} title={path}>
          <span class="symbol"><PathIcon {path} /></span>
          <span class="caption"><strong>{fileName(path)}</strong><small>{path}</small></span>
        </button>
        <button aria-label={$t("tray.copy_file")} title={$t("tray.copy_file")} onclick={() => copy([path])}><Icon iconName="TbCopy" /></button>
        <button aria-label={$t("tray.reveal")} title={$t("tray.reveal")} onclick={() => invoke(MacUiCommand.SelectFileOnExplorer, { path }).catch(() => message = $t("tray.missing"))}><Icon iconName="TbFolderOpen" /></button>
        <button aria-label={$t("tray.remove")} title={$t("tray.remove")} onclick={() => { shelf.remove(path); message = ""; }}><Icon iconName="TbX" /></button>
      </div>
    {:else}
      <button class="empty" onclick={pick}><Icon iconName="TbInbox" />{$t("tray.drop")}</button>
    {/each}
  </div>
  <small role="status">{shelf.failed ? $t("tray.unsaved") : message || $t("tray.hint")}</small>
</section>
