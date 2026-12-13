import type { i18n as I18n, TFunction } from "i18next";
import { getResourceText } from "libs/ui/react/utils";
import { widgets } from "../../state/resources";
import { shortcutGroups } from "../shortcuts/application";
import { monitors } from "../../state/system";
import { getDevTools } from "../developer/application";

export const sections = [
  { route: "/", key: "overview", icon: "TbSmartHome", groups: [] },
  { route: "/system", key: "system", icon: "TbSettings", groups: ["general", "performance", "developer"] },
  { route: "/appearance", key: "appearance", icon: "TbPalette", groups: ["appearance"] },
  { route: "/wallpapers", key: "wallpapers", icon: "TbPhoto", groups: ["wallpaper-manager", "wallpapers"] },
  { route: "/desktop", key: "desktop", icon: "TbLayoutGrid", groups: ["desktop-shell"] },
  { route: "/dock", key: "dock", icon: "TbLayoutBottombar", groups: ["weg", "material", "apps-menu"] },
  { route: "/toolbar", key: "toolbar", icon: "TbLayoutNavbar", groups: ["fancy-toolbar", "dynamic-island"] },
  { route: "/notifications", key: "notifications", icon: "TbBell", groups: ["flyouts"] },
  { route: "/windows", key: "windows", icon: "TbAppWindow", groups: ["task-switcher", "shortcuts"] },
  { route: "/extras", key: "extras", icon: "TbInfoCircle", groups: ["extras"] },
] as const;

export const widgetGroups: Record<string, string> = {
  "@macui/desktop-shell": "/desktop",
  "@macui/dynamic-island": "/toolbar",
  "@macui/weg": "/dock",
  "@macui/fancy-toolbar": "/toolbar",
  "@macui/apps-menu": "/dock",
  "@macui/task-switcher": "/windows",
  "@macui/flyouts": "/notifications",
  "@macui/wallpaper-manager": "/wallpapers",
};
export const widgetRoute = (id: string) =>
  widgetGroups[id]
    ? `${widgetGroups[id]}?${new URLSearchParams({ section: id.split("/")[1]! })}`
    : `/widget?${new URLSearchParams({ id })}`;

export const pageRoutes: Record<string, string> = {
  "/general": "/system?section=general",
  "/devices": "/system",
  "/advanced": "/system?section=developer",
  "/shortcuts": "/windows?section=shortcuts",
  "/monitors": "/system",
  "/specific_apps": "/system",
  "/developer": "/system?section=developer",
};

export function currentPage(path: string) {
  return sections.find((item) => item.route === path);
}

export interface Destination {
  route: string;
  label: string;
  icon: string;
  hint?: string;
}

export function destinations(t: TFunction, i18n: I18n): Destination[] {
  const items: Destination[] = [];
  for (const { route, key, icon, groups } of sections) {
    const label = t(`preferences.${key}`);
    items.push({ route, label, icon });
    if (groups.length > 1) {
      for (const id of groups) {
        items.push({ route: route + "?section=" + id, label: t(`preferences.groups.${id}`), icon, hint: label });
      }
    }
  }
  for (const widget of widgets.value.filter((w) => !w.hidden && !widgetGroups[w.id])) {
    items.push({
      route: widgetRoute(widget.id),
      label: getResourceText(widget.metadata.displayName, i18n.language),
      icon: widget.icon || "TbLayoutGrid",
    });
  }
  return items;
}

export function searchSettings(query: string, t: TFunction, i18n: I18n): Destination[] {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [];
  const pages = destinations(t, i18n);
  const results = pages.filter((p) => p.label.toLocaleLowerCase().includes(q));
  const add = (value: unknown, route: string) => {
    if (typeof value === "string" && value.length < 90 && value.toLocaleLowerCase().includes(q)) {
      const page = pages.find((p) => p.route === route) ?? pages.find((p) => p.route === route.split("?")[0]);
      if (page && !results.some((p) => p.route.split("&find=")[0] === route && p.label === value)) {
        results.push({
          ...page,
          route: route + (route.includes("?") ? "&" : "?") + new URLSearchParams({ find: value }),
          label: value,
          hint: page.label,
        });
      }
    } else if (value && typeof value === "object") {
      Object.entries(value)
        .filter(([key]) =>
          !/(description|hint|tooltip|_tip$|^theme$|^icon_pack$|^options$|_failed$|^preview$)/i.test(key)
        )
        .forEach(([, v]) => add(v, route));
    }
  };
  const groups: Record<string, string[]> = {
    "/system?section=general": [
      "general.language",
      "general.startup",
      "general.date_format",
      "general.start_of_week",
      "extras.streaming_mode",
    ],
    "/system?section=performance": [
      "general.performance_mode",
      "general.hardware_acceleration",
      "general.suspend_on_game_mode",
      "general.polling_interval",
    ],
    "/system?section=developer": [
      "devtools.enable",
      ...(getDevTools()
        ? [
          "devtools.unlock_shortcuts",
          "devtools.unstable_optimizations",
          "devtools.tools",
          "devtools.color_palette",
          "devtools.shared_components",
          "devtools.widgets_debug.tab",
        ]
        : []),
    ],
    "/appearance": ["preferences.modes", "mac_local.contrast_glass", "general.accent_color"],
    "/dock?section=weg": [
      "weg.overall_size",
      "weg.motion",
      "weg.window_animation.label",
      "weg.dock_side",
      "weg.width",
      "weg.margin",
      "weg.padding",
      "weg.items.gap",
      "weg.auto_hide",
      "weg.delay_to_show",
      "weg.delay_to_hide",
      "weg.items.show_window_title",
      "weg.items.show_instance_counter",
      "weg.items.split_windows",
      "weg.items.middle_click_action.label",
      "weg.import_from_taskbar",
      "settings_detail.layout",
      "settings_detail.applications",
      "settings_detail.behavior",
      ...(monitors.value.length > 1
        ? ["weg.items.temporal_visibility.label", "weg.items.pinned_visibility.label"]
        : []),
      ...(getDevTools() ? ["weg.show_end_task"] : []),
    ],
    "/dock?section=material": [
      "desktop_glass.title",
      "desktop_glass.reset",
      "desktop_glass.dockTransparency",
      "desktop_glass.dockGloss",
    ],
    "/toolbar?section=fancy-toolbar": [
      "toolbar.dock_side",
      "toolbar.item_size",
      "toolbar.auto_hide",
      "toolbar.padding",
      "toolbar.margin",
      "toolbar.delay_to_show",
      "toolbar.delay_to_hide",
    ],
    "/toolbar?section=dynamic-island": ["toolbar.open_island"],
    "/wallpapers?section=wallpaper-manager": [
      "wall.default_collection",
      "wall.use_accent_color",
      "wall.coverage_pause_threshold",
      "wall.interval",
      "wall.random",
    ],
    "/wallpapers?section=wallpapers": ["wall.collections", "wall.create_collection", "resources.import_wallpapers"],
    "/windows?section=shortcuts": [
      "shortcuts.enable",
      "shortcuts.reset",
      "preferences.vdMain",
      "preferences.vdSwitch",
      "preferences.vdSend",
      "preferences.vdMove",
    ],
    "/desktop": [
      "clock",
      "widgets",
      "weather",
      "tasks",
      "calendar",
      "widgetPositionsLocked",
      "spacing",
      "horizontalSpacing",
      "verticalSpacing",
      "snapBoxes",
      "glass",
      "glassTransparency",
      "glassBlur",
      "glass_reset",
      "icons",
      "layout",
      "arrange",
      "size",
      "snapToGrid",
      "showGrid",
      "layoutLocked",
    ].map((key) => "desktop_controls." + key),
    "/extras": ["extras.clear_icons", "extras.relaunch", "extras.version", "mac_ui.license", "mac_ui.updates"],
  };
  for (const [route, keys] of Object.entries(groups)) {
    for (const key of keys) if (i18n.exists(key)) add(t(key, { returnObjects: true }), route);
  }
  const walk = (defs: any[], route: string) =>
    defs.forEach((def) => {
      if (def.group) {
        add(getResourceText(def.group.label, i18n.language), route);
        walk(def.group.items, route);
      } else if (def.label && (def.key !== "onlyOnActiveMonitor" || monitors.value.length > 1)) {
        add(getResourceText(def.label, i18n.language), route);
      }
    });
  for (const widget of widgets.value.filter((w) => !w.hidden || widgetGroups[w.id])) {
    walk(widget.settings, widgetRoute(widget.id));
  }
  const shortcuts = shortcutGroups.value;
  for (
    const group of [
      ...Object.values(shortcuts.system),
      ...Array.from(shortcuts.byWidget.values(), (g) => g.entries),
    ]
  ) {
    for (const entry of group) add(getResourceText(entry.label, i18n.language), "/windows?section=shortcuts");
  }
  return results.slice(0, 24);
}
