import { mount, tick } from "svelte";
import { preparePreview } from "./state.svelte";
import App from "./App.svelte";
import { Settings, Widget } from "@macui/lib";
import { locale } from "libs/ui/svelte/utils/i18n";

import "@macui/lib/styles/reset.css";
import "libs/ui/styles/frosted-material.css";
import { trackFrostedSurfaces } from "libs/ui/svelte/utils/frostedSurfaces";

const root = document.getElementById("root")!;
const setLanguage = (lang: string) => locale.set(["zh-CN", "zh-TW"].includes(lang) ? lang : "en");
await Settings.onChange(settings => { void setLanguage(settings.language); });
await setLanguage((await Settings.getAsync()).language);

await Widget.self.init({
  autoSizeByContent: root,
  hideOnFocusLoss: true,
  focusPopupOnShow: ({ customArgs }) => !customArgs?.hoverAnchor,
  async beforePopupShow(payload) {
    preparePreview(payload);
    await tick();
  },
});

mount(App, {
  target: root,
});
trackFrostedSurfaces(".folder.mac-frosted-surface", true);
