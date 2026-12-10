<script lang="ts">
  import { Widget } from "@macui/lib";
  import { onMount } from "svelte";
  import Dock from "./components/Dock.svelte";
  import { settingsState } from "./state/settings.svelte.ts";

  onMount(() => {
    Widget.self.ready({ show: true }).then(() => {
      settingsState.isReady = true;
    });
  });
</script>

<Dock />
