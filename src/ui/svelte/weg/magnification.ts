import { dockLens, dockMotionDefaults } from "../../../../libs/ui/utils/dockMotion.ts";

export { dockLens };

export function attachDockMagnification(dock: HTMLElement, motion = dockMotionDefaults) {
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
    if (!fits || !pointer || motion.hoverMagnification === 100 || reduced.matches || dock.querySelector(".dragging")) {
      for (const node of moved) node.style.removeProperty("transform");
      moved.clear();
      return;
    }
    // offsetLeft/Top are layout coordinates, unaffected by the previous frame's transform.
    const nodes = Array.from(row.querySelectorAll<HTMLElement>(".weg-item-overlay, .weg-separator.visible, .dock-menu-handle"));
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
    const lens = dockLens(cells, horizontal ? pointer.clientX : pointer.clientY, size, padding, motion);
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
    const divider = event.target instanceof Element && event.target.closest(".weg-separator, .dock-menu-handle");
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
