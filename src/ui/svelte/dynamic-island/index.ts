import { mount, tick } from "svelte";
import { Settings, Widget } from "@macui/lib";
import { locale } from "libs/ui/svelte/utils/i18n";
import { configureMacPanel } from "libs/ui/svelte/utils/macPanel";
import App from "./App.svelte";
import { popup } from "./popup.svelte";
import "@macui/lib/styles/reset.css";
import "libs/ui/svelte/styles/mac-panels.css";
import "../calendar-popup/calendar.css";
import "moment/min/locales";

const root = document.getElementById("root")!;
const setLanguage = (lang: string) => locale.set(["zh-CN"].includes(lang) ? lang : "en");
await Settings.onChange(settings => { void setLanguage(settings.language); });
await setLanguage((await Settings.getAsync()).language);
document.documentElement.dataset.widgetHidden = "";
await Widget.self.init({
  autoSizeByContent: root,
  focusPopupOnShow: ({ customArgs }) => !customArgs?.hoverAnchor,
  async beforePopupShow(payload) {
    await popup.prepare(payload);
    await tick();
  },
});
await configureMacPanel(Widget.self);
mount(App, { target: root });
