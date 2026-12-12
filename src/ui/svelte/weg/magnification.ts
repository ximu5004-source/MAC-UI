type Cell = { center: number; width: number; icon: boolean };

// The first and last icon edges define the resting row, not the monitor.
// Spend nearby gaps first, preserving a little space between adjacent icons.
export function dockLens(cells: Cell[], cursor: number, size: number, padding = 0) {
  const first = cells[0], last = cells.at(-1);
  if (!first || !last || size <= 0) return [];
  // Keep the divider's resting hit area neutral even if the previous frame
  // shifted the actual line to one side of the pointer.
  if (cells.some(({ icon, center, width }) => !icon && Math.abs(cursor - center) <= width / 2 + 4)) {
    return cells.map(() => ({ offset: 0, scale: 1 }));
  }
  let available = 0;
  let total = 0;
  let weightedCenter = 0;
  const adjustments = cells.map(({ center, width, icon }, i) => {
    const prev = cells[i - 1];
    if (prev) {
      const gap = center - prev.center - (prev.width + width) / 2;
      available += Math.max(0, gap - 2);
    }
    const distance = Math.min(1, Math.abs(center - cursor) / (size * 2.16));
    const extra = icon ? Math.min(size, width) * 0.22 * (1 + Math.cos(Math.PI * distance)) : 0;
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

export function attachDockMagnification(dock: HTMLElement) {
  const row = dock.querySelector<HTMLElement>(".weg-items")!;
  const viewport = dock.querySelector<HTMLElement>(".weg-items-container")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let pointer: PointerEvent | undefined;
  let frame = 0;
  const moved = new Set<HTMLElement>();

  function update() {
    frame = 0;
    const horizontal = dock.classList.contains("horizontal");
    const size = horizontal ? row.offsetHeight : row.offsetWidth;
    const fits = horizontal ? row.offsetWidth <= viewport.clientWidth : row.offsetHeight <= viewport.clientHeight;
    dock.toggleAttribute("data-expand", fits);
    if (!fits || !pointer || reduced.matches || dock.querySelector(".dragging")) {
      for (const node of moved) node.style.removeProperty("transform");
      moved.clear();
      return;
    }
    // offsetLeft/Top are layout coordinates, unaffected by the previous frame's transform.
    const nodes = Array.from(row.querySelectorAll<HTMLElement>(".weg-item-overlay, .weg-separator.visible"));
    const rect = row.getBoundingClientRect();
    const cells = nodes.map(node => {
      const width = horizontal ? node.offsetWidth : node.offsetHeight;
      let center = width / 2 + (horizontal ? rect.left : rect.top);
      for (let el: HTMLElement | null = node; el && el !== row; el = el.offsetParent as HTMLElement | null) {
        center += horizontal ? el.offsetLeft : el.offsetTop;
      }
      return { center, width, icon: node.classList.contains("weg-item-overlay") };
    });
    const viewportRect = viewport.getBoundingClientRect();
    const padding = horizontal ? Math.min(rect.left - viewportRect.left, viewportRect.right - rect.right)
      : Math.min(rect.top - viewportRect.top, viewportRect.bottom - rect.bottom);
    const lens = dockLens(cells, horizontal ? pointer.clientX : pointer.clientY, size, padding);
    lens.forEach(({ offset, scale }, i) => {
      const node = nodes[i]!;
      node.style.transform = (horizontal ? "translateX(" : "translateY(") + offset.toFixed(2) +
        "px) scale(" + scale.toFixed(4) + ")";
      moved.add(node);
    });
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function reset() {
    pointer = undefined;
    schedule();
  }
  function move(event: PointerEvent) {
    const divider = event.target instanceof Element && event.target.closest(".weg-separator");
    pointer = event.pointerType === "mouse" && !event.buttons && !divider ? event : undefined;
    schedule();
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(viewport);
  resize.observe(row);
  reduced.addEventListener("change", reset);
  dock.addEventListener("pointermove", move);
  dock.addEventListener("pointerleave", reset);
  dock.addEventListener("pointercancel", reset);
  window.addEventListener("blur", reset);
  return () => {
    resize.disconnect();
    reduced.removeEventListener("change", reset);
    dock.removeEventListener("pointermove", move);
    dock.removeEventListener("pointerleave", reset);
    dock.removeEventListener("pointercancel", reset);
    window.removeEventListener("blur", reset);
    cancelAnimationFrame(frame);
    pointer = undefined;
    update();
  };
}
