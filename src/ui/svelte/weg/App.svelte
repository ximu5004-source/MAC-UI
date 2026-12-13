<script lang="ts">
  import { Widget } from "@macui/lib";
  import { event as events } from "@macui/lib/tauri";
  import { onMount } from "svelte";
  import Dock from "./components/Dock.svelte";
  import { settingsState } from "./state/settings.svelte.ts";
  import { windowsState } from "./state/windows.svelte.ts";

  onMount(() => {
    Widget.self.ready({ show: false }).then(() => {
      settingsState.isReady = true;
    });
  });

  $effect(() => {
    if (!settingsState.isReady) return;
    if (windowsState.gameActive) {
      void Widget.self.hide().catch(console.error);
      void events.emit("macui:dismiss-dock-hover").catch(console.error);
    } else {
      void Widget.self.show().catch(console.error);
    }
  });
</script>

<Dock />
