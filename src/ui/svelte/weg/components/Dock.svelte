<script lang="ts">
  import { invoke, MacUiCommand } from "@macui/lib";
  import {
    MacUiWegMode,
    WegPinnedItemsVisibility,
    WegTemporalItemsVisibility,
  } from "@macui/lib/types";
  import { DragDropProvider, DragOverlay } from "@dnd-kit/svelte";
  import { move } from "@dnd-kit/helpers";
  import { onDestroy } from "svelte";
  import { BackgroundByLayers } from "libs/ui/svelte/components/BackgroundByLayers";
  import { t } from "../i18n/index.ts";
  import { dockState, listToGroups } from "../state/items.svelte.ts";
  import { settingsState } from "../state/settings.svelte.ts";
  import { systemState } from "../state/system.svelte.ts";
  import { interactables, getWindowsForItem } from "../state/windows.svelte.ts";
  import { dockShouldBeHidden, setDockIsDraggingItem } from "../state/hidden.svelte.ts";
  import { getMacUiWegMenu } from "../dockMenu.ts";
  import { createDragDropManager } from "libs/ui/dnd.ts";
  import type { SwItem } from "../types.ts";
  import DockItemsGroup from "./DockItemsGroup.svelte";
  import WegItemSwitch from "./WegItemSwitch.svelte";
  import { glassAppearanceStyle, GLASS_SETTINGS_WIDGET } from "libs/ui/utils/glassAppearance";
  import "libs/ui/styles/glass-material.css";
  import { attachDockAnimationTargets } from "../animationTargets";
  import { attachDockMagnification } from "../magnification";
  import { normalizeDockMotion } from "libs/ui/utils/dockMotion";

  // Workaround for https://github.com/clauderic/dnd-kit/issues/2112
  const manager = createDragDropManager();
  onDestroy(() => manager.destroy());

  const settings = $derived(settingsState.value as any);
  const motion = $derived(normalizeDockMotion(settingsState.value));
  const isHorizontal = $derived(settings?.position === "Top" || settings?.position === "Bottom");

  function isItemVisible(item: SwItem): boolean {
    const pinnedVisibility = settings?.pinnedItemsVisibility as WegPinnedItemsVisibility;
    const temporalVisibility = settings?.temporalItemsVisibility as WegTemporalItemsVisibility;
    const monitor = systemState.currentMonitor;

    const showPinned = pinnedVisibility === WegPinnedItemsVisibility.Always || monitor.isPrimary;
    const filterByMonitor = temporalVisibility === WegTemporalItemsVisibility.OnMonitor;

    const windows = filterByMonitor
      ? interactables.value.filter((w) => w.monitor === monitor.id)
      : interactables.value;

    if (item.type !== "AppOrFile") {
      return showPinned;
    }
    if (item.pinned && showPinned) {
      return true;
    }
    return getWindowsForItem(item as any, windows).length > 0;
  }

  // splits the flat items array (left..., left-separator, center..., right-separator, ...right)
  // into their three groups, same as the toolbar does
  const groupedItems = $derived(listToGroups(dockState.items, true));
  const visibleGroupedItems = $derived.by(() => ({
    left: groupedItems.left.filter(isItemVisible),
    center: groupedItems.center.filter(isItemVisible),
    right: groupedItems.right.filter(isItemVisible),
  }));

  const isEmpty = $derived(
    [
      ...visibleGroupedItems.left,
      ...visibleGroupedItems.center,
      ...visibleGroupedItems.right,
    ].filter((c) => c.type !== "Separator").length === 0,
  );

  const itemIndexById = $derived.by(() => {
    const map = new Map<string, number>();
    dockState.items.forEach((item, i) => map.set(item.id, i));
    return map;
  });

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const alignX = settingsState.popupAlignX;
    const alignY = settingsState.popupAlignY;
    const button = e.currentTarget instanceof HTMLButtonElement ? e.currentTarget : null;
    const bounds = button && !e.detail ? button.getBoundingClientRect() : null;
    const cursor = bounds
      ? { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 }
      : { x: e.clientX, y: e.clientY };
    invoke(MacUiCommand.TriggerContextMenu, {
      menu: { ...getMacUiWegMenu($t, cursor), alignX, alignY },
      forwardTo: null,
    });
  }

  function handleDragOver(event: any) {
    const temp = dockState.items.map((item) => item.id);
    const newIds = move(temp, event);
    dockState.items = newIds.map((id) => dockState.items.find((item) => item.id === id)!);
  }

  function handleDragStart() {
    setDockIsDraggingItem(true);
  }

  function handleDragEnd() {
    setDockIsDraggingItem(false);
  }
</script>

<div
  {@attach attachDockAnimationTargets}
  {@attach (dock) => attachDockMagnification(dock, motion)}
  role="toolbar"
  tabindex="0"
  data-has-margin={!!settings?.margin}
  data-size={settings?.mode === MacUiWegMode.FullWidth ? "full-width" : "min-content"}
  class="taskbar mac-dock-material {settingsState.position.toLowerCase()}"
  data-mac-material="dock"
  data-bounce={motion.launchBounceHeight > 0}
  style={glassAppearanceStyle(settingsState.allByWidget[GLASS_SETTINGS_WIDGET]?.glassAppearance)}
  style:--dock-hover-duration={motion.hoverDuration + "ms"}
  style:--dock-bounce-height={motion.launchBounceHeight + "%"}
  class:horizontal={isHorizontal}
  class:vertical={!isHorizontal}
  class:hidden={dockShouldBeHidden.value}
  oncontextmenucapture={(event) => { if (event.shiftKey) onContextMenu(event); }}
  oncontextmenu={onContextMenu}
>
  <BackgroundByLayers />
  <div class="weg-items-container">
    <DragDropProvider
      {manager}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
    >
      <div class="weg-items">
        {#if isEmpty}
          <span class="weg-empty-state-label">{$t("weg.empty")}</span>
        {:else}
          <DockItemsGroup id="left" items={visibleGroupedItems.left} {itemIndexById} />
          <DockItemsGroup id="center" items={visibleGroupedItems.center} {itemIndexById} />
          <DockItemsGroup id="right" items={visibleGroupedItems.right} {itemIndexById} openMenu={onContextMenu} />
        {/if}
      </div>

      <DragOverlay>
        {#snippet children(source)}
          {@const overlayItem = dockState.items.find((c) => c.id === source.id)}
          {#if overlayItem}
            <div inert aria-hidden="true">
              <WegItemSwitch item={overlayItem} isOverlay />
            </div>
          {/if}
        {/snippet}
      </DragOverlay>
    </DragDropProvider>
  </div>
</div>
