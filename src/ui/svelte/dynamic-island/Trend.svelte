<script lang="ts">
  type Metric = "cpu" | "ram" | "gpu" | "rx" | "tx";
  type Sample = { at: number } & Record<Metric, number | null>;
  let { samples, metric, secondary, max = 100 }: { samples: Sample[]; metric: Metric; secondary?: Metric; max?: number } = $props();
  function line(series: Metric) {
    const end = samples.at(-1)?.at ?? 0;
    const duration = Math.max(1000, end - (samples[0]?.at ?? end));
    let path = "", connected = false;
    for (const sample of samples) {
      const value = sample[series];
      if (value === null) { connected = false; continue; }
      const x = 239 - (end - sample.at) / duration * 238;
      const y = 37 - Math.min(1, Math.max(0, value / max)) * 35;
      path += (connected ? " L" : " M") + x.toFixed(2) + " " + y.toFixed(2);
      if (!connected) path += " l0.01 0";
      connected = true;
    }
    return path;
  }
</script>

<svg viewBox="0 0 240 40" preserveAspectRatio="none" aria-hidden="true">
  <path class="grid" d="M0 2H240 M0 19.5H240 M0 37H240" />
  <path class="trace" d={line(metric)} />
  {#if secondary}<path class="trace secondary" d={line(secondary)} />{/if}
</svg>

<style>
  svg { width: 100%; height: 40px; display: block; margin-top: auto; overflow: hidden; }
  path { fill: none; vector-effect: non-scaling-stroke; }
  .grid { stroke: #2c2e31; stroke-width: 1; stroke-dasharray: 2 4; }
  .trace { stroke: var(--tone); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  .secondary { stroke: #69cddd; stroke-width: 1.5; stroke-dasharray: 4 2; }
</style>
