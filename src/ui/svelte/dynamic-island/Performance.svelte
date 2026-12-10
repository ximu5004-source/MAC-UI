<script lang="ts">
  import { invoke, MacUiCommand } from "@macui/lib";
  import type { Core, Memory, NetworkStatistics } from "@macui/lib/types";
  import { onMount } from "svelte";
  import { Icon } from "libs/ui/svelte/components/Icon";
  import { resolveScopes } from "libs/ui/svelte/utils/scopes.svelte";
  import { t } from "libs/ui/svelte/utils/i18n";
  import Trend from "./Trend.svelte";

  const stats = $derived(resolveScopes(["cpu", "memory", "networkStatistics"], { userSourceName: "" }).data);
  const cores = $derived(stats.cores as Core[] | undefined);
  const memory = $derived(stats.memory as Memory | undefined);
  const adapters = $derived(stats.networkStatistics as NetworkStatistics[] | undefined);
  const cpu = $derived(cores?.length ? cores.reduce((sum, c) => sum + c.usage, 0) / cores.length : null);
  const total = $derived(Number(memory?.total ?? 0));
  const used = $derived(total ? Math.max(0, total - Number(memory?.free)) : null);
  const ram = $derived(used === null ? null : used / total * 100);
  const rx = $derived(adapters?.length ? adapters.reduce((sum, a) => sum + Number(a.received), 0) : null);
  const tx = $derived(adapters?.length ? adapters.reduce((sum, a) => sum + Number(a.transmitted), 0) : null);
  let gpu = $state<number | null>(null);
  let attempts = $state(0);
  type Sample = { at: number; cpu: number | null; ram: number | null; gpu: number | null; rx: number | null; tx: number | null };
  let samples = $state<Sample[]>([]);
  const seconds = $derived(samples.length > 1 ? Math.round((samples[samples.length - 1]!.at - samples[0]!.at) / 1000) : 0);
  const networkScale = $derived(Math.max(1024, ...samples.map(s => Math.max(s.rx ?? 0, s.tx ?? 0))));
  const percent = (v: number | null) => v === null ? "—" : Math.round(v) + "%";
  const bytes = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return "—";
    const units = ["B", "KiB", "MiB", "GiB", "TiB"];
    const index = Math.min(units.length - 1, Math.floor(Math.log2(Math.max(1, v)) / 10));
    return Number((v / 1024 ** index).toFixed(index ? 1 : 0)) + " " + units[index];
  };

  onMount(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    let generation = 0;
    const updateVisibility = () => {
      clearInterval(interval);
      const revision = ++generation;
      samples = []; gpu = null; attempts = 0;
      if (document.hidden || document.documentElement.hasAttribute("data-widget-hidden")) return;
      let pending = false;
      const sample = async () => {
        if (pending) return;
        pending = true;
        const value = await invoke(MacUiCommand.GetSystemGpuUsage).catch(() => null);
        pending = false;
        if (revision !== generation) return;
        gpu = typeof value === "number" && Number.isFinite(value) ? value : null;
        attempts++;
        const at = performance.now();
        samples = [...samples.filter(s => at - s.at <= 60000), { at, cpu, ram, gpu, rx, tx }];
      };
      void sample();
      interval = setInterval(() => void sample(), 1000);
    };
    const observer = new MutationObserver(updateVisibility);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-widget-hidden"] });
    document.addEventListener("visibilitychange", updateVisibility);
    updateVisibility();
    return () => { generation++; clearInterval(interval); observer.disconnect(); document.removeEventListener("visibilitychange", updateVisibility); };
  });
</script>

<div class="dashboard">
  <div class="time-range"><span></span>{seconds ? $t("island.history", { n: String(seconds) }) : $t("island.measuring")}</div>
  <div class="metrics">
    {#each ([
      { key: "cpu", label: $t("island.cpu"), icon: "TbCpu", color: "#7dbdff", value: cpu, detail: cores?.[0]?.brand || "" },
      { key: "ram", label: $t("island.memory"), icon: "TbDatabase", color: "#ba9cff", value: ram, detail: total ? $t("island.memory_used", { used: bytes(used), total: bytes(total) }) : "" },
      { key: "gpu", label: $t("island.gpu"), icon: "LuCircuitBoard", color: "#74dbac", value: gpu, detail: gpu !== null ? $t("island.gpu_engine") : $t(attempts < 2 ? "island.measuring" : "island.unavailable") },
    ] as const) as metric (metric.key)}
      <section class="tile" style:--tone={metric.color} aria-label={metric.label}>
        <h3><Icon iconName={metric.icon} />{metric.label}</h3>
        <strong>{percent(metric.value)}</strong>
        <small title={metric.detail}>{metric.detail}</small>
        <Trend {samples} metric={metric.key} />
      </section>
    {/each}
    <section class="tile network" style:--tone="#ffbd7e" aria-label={$t("island.network")}>
      <h3><Icon iconName="TbActivity" />{$t("island.network")}</h3>
      <div class="rate"><span>{$t("island.receive")}</span><b>{rx === null ? "—" : bytes(rx) + "/s"}</b></div>
      <div class="rate send"><span>{$t("island.send")}</span><b>{tx === null ? "—" : bytes(tx) + "/s"}</b></div>
      <Trend {samples} metric="rx" secondary="tx" max={networkScale} />
    </section>
  </div>
</div>

<style>
  .dashboard { container-type: inline-size; }
  .time-range { display: flex; align-items: center; gap: 6px; color: #bdbdbd; font-size: 11px; margin-bottom: 8px; }
  .time-range span { width: 6px; height: 6px; border-radius: 50%; background: #80d6a4; }
  .metrics { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
  .tile { display: flex; flex-direction: column; min-width: 0; margin: 0; padding: 12px 12px 8px; background: #101112; border: 1px solid #292a2c; border-radius: 14px; }
  h3 { display: flex; align-items: center; gap: 6px; font: 600 12px/1.3 "Segoe UI", sans-serif; color: #dedee0; margin: 0 0 7px; }
  h3 :global(svg) { color: var(--tone); width: 15px; height: 15px; }
  strong { font-size: 27px; line-height: 1.1; color: #fff; letter-spacing: -.6px; }
  strong, b { font-variant-numeric: tabular-nums; }
  small { display: block; min-height: 16px; margin: 3px 0 6px; font-size: 11px; color: #aaaeb4; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .rate { display: flex; justify-content: space-between; align-items: baseline; gap: 4px; font-size: 11px; color: var(--tone); }
  .rate b { font-size: 16px; color: #fff; } .send { color: #69cddd; margin-bottom: 6px; }
  @container (max-width: 300px) { .metrics { grid-template-columns: 1fr; } }
</style>
