import type { Settings, WidgetId } from "@macui/types";
import { invoke, MacUiCommand, MacUiEvent, subscribe } from "../../handlers/mod.ts";

let initialization: Promise<void> | undefined;
let systemTheme: MediaQueryList | undefined;

function renderAppearance(): void {
  const root = document.documentElement;
  const mode = root.dataset.appearanceMode;
  const dark = mode === "dark" || (mode === "auto" && systemTheme?.matches);
  root.dataset.colorScheme = dark ? "dark" : "light";
  root.style.colorScheme = root.dataset.colorScheme;
  globalThis.dispatchEvent(new Event("macui-color-scheme-change"));
}

function onSystemThemeChange(): void {
  if (document.documentElement.dataset.appearanceMode === "auto") renderAppearance();
}

export function applyColorScheme(settings: Pick<Settings, "byWidget">): void {
  const preferences = settings.byWidget["@macui/settings" as WidgetId];
  const mode = preferences?.appearanceMode;
  const root = document.documentElement;
  root.dataset.glassContrast = preferences?.colorScheme === "dark" ? "enhanced" : "original";
  root.dataset.appearanceMode = mode === "dark" || mode === "auto" ? mode : "light";
  if (mode === "auto" && !systemTheme) {
    systemTheme = matchMedia("(prefers-color-scheme: dark)");
    systemTheme.addEventListener("change", onSystemThemeChange);
  }
  renderAppearance();
}

export function initializeColorScheme(): Promise<void> {
  return initialization ??= (async () => {
    // Subscribe first, so a save arriving during the initial fetch cannot be overwritten.
    let changed = false;
    await subscribe(MacUiEvent.StateSettingsChanged, ({ payload }) => {
      changed = true;
      applyColorScheme(payload);
    });
    const settings = await invoke(MacUiCommand.StateGetSettings, { path: null });
    if (!changed) applyColorScheme(settings);
  })().catch((error) => {
    document.documentElement.dataset.glassContrast = "original";
    document.documentElement.dataset.appearanceMode = "light";
    renderAppearance();
    console.error("MAC UI appearance initialization failed", error);
  });
}
