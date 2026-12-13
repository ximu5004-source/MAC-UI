export const dockMotionDefaults = {
  hoverMagnification: 144,
  hoverRange: 216,
  hoverDuration: 120,
  launchBounceHeight: 62,
};

export type DockMotion = typeof dockMotionDefaults;

export const dockMotionLimits = {
  hoverMagnification: [100, 180],
  hoverRange: [100, 400],
  hoverDuration: [0, 400],
  launchBounceHeight: [0, 100],
} as const;

export function normalizeDockMotion(settings: Partial<DockMotion>): DockMotion {
  const motion = { ...dockMotionDefaults };
  for (const key of Object.keys(motion) as (keyof DockMotion)[]) {
    const value = settings[key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const [min, max] = dockMotionLimits[key];
    motion[key] = Math.max(min, Math.min(max, Math.round(value)));
  }
  return motion;
}

type Cell = { center: number; width: number; icon: boolean };

// The first and last icon edges define the resting row, not the monitor.
// Spend nearby gaps first, preserving a little space between adjacent icons.
export function dockLens(cells: Cell[], cursor: number, size: number, padding = 0, motion = dockMotionDefaults) {
  const first = cells[0], last = cells.at(-1);
  if (!first || !last || size <= 0) return [];
  // Keep the divider's resting hit area neutral even if the previous frame
  // shifted the actual line to one side of the pointer.
  if (cells.some(({ icon, center, width }) => !icon && Math.abs(cursor - center) <= width / 2 + 4)) {
    return cells.map(() => ({ offset: 0, scale: 1 }));
  }
  const radius = size * motion.hoverRange / 100;
  const amplitude = (motion.hoverMagnification - 100) / 200;
  let available = 0;
  let total = 0;
  let weightedCenter = 0;
  const adjustments = cells.map(({ center, width, icon }, i) => {
    const prev = cells[i - 1];
    if (prev) {
      const gap = center - prev.center - (prev.width + width) / 2;
      available += Math.max(0, gap - 2);
    }
    const distance = Math.min(1, Math.abs(center - cursor) / radius);
    const extra = icon ? Math.min(size, width) * amplitude * (1 + Math.cos(Math.PI * distance)) : 0;
    weightedCenter += available * extra;
    total += extra;
    return { before: available, extra };
  });
  // Short rows may borrow a little padding, but never cross the material edge.
  const inset = Math.min(Math.max(0, padding - 4), Math.max(0, total - available) / 2);
  const growth = Math.min(total, available + inset * 2);
  const gain = total ? growth / total : 0;
  const center = total ? weightedCenter / total : 0;
  const start = Math.max(-inset, Math.min(center - growth / 2, available + inset - growth));
  let used = 0;
  return adjustments.map(({ before, extra }, i) => {
    const delta = extra * gain;
    const absorbed = Math.min(growth, Math.max(0, before - start));
    const offset = used + delta / 2 - absorbed;
    used += delta;
    return { offset, scale: 1 + delta / Math.max(1, cells[i]!.width) };
  });
}
