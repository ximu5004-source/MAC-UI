import { currentMonitorId, monitors } from "./getters.svelte.ts";

const _currentMonitor = $derived.by(() => {
  const monitor = monitors.value.find((m) => m.id === currentMonitorId);
  if (!monitor) {
    throw new Error("Current monitor not found");
  }
  return monitor;
});

class SystemState {
  get currentMonitor() {
    return _currentMonitor;
  }
}

export const systemState = new SystemState();
