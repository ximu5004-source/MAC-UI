import { computed, effect, signal } from "@preact/signals";
import type { WidgetId } from "@macui/lib/types";
import { settings } from "./mod";

const SETTINGS_WIDGET = "@macui/settings" as WidgetId;
export type AppearanceMode = "light" | "dark" | "auto";

const media = matchMedia("(prefers-color-scheme: dark)");
const systemDark = signal(media.matches);
media.addEventListener("change", (event) => { systemDark.value = event.matches; });

export const appearanceMode = computed<AppearanceMode>(() => {
  const mode = settings.value.byWidget[SETTINGS_WIDGET]?.appearanceMode;
  return mode === "dark" || mode === "auto" ? mode : "light";
});
export const darkAppearance = computed(() =>
  appearanceMode.value === "auto" ? systemDark.value : appearanceMode.value === "dark"
);
export const enhancedContrast = computed(() =>
  settings.value.byWidget[SETTINGS_WIDGET]?.colorScheme === "dark"
);

effect(() => {
  const root = document.documentElement;
  root.dataset.appearanceMode = appearanceMode.value;
  root.dataset.glassContrast = enhancedContrast.value ? "enhanced" : "original";
  root.dataset.colorScheme = darkAppearance.value ? "dark" : "light";
  root.style.colorScheme = root.dataset.colorScheme;
});

export function updateAppearance(patch: { appearanceMode?: AppearanceMode; colorScheme?: "light" | "dark" }) {
  settings.value = {
    ...settings.value,
    byWidget: {
      ...settings.value.byWidget,
      [SETTINGS_WIDGET]: {
        enabled: true,
        ...settings.value.byWidget[SETTINGS_WIDGET],
        ...patch,
      },
    },
  };
}
