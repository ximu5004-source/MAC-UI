import { mount } from "svelte";
import App from "./app.svelte";
import { Widget } from "@macui/lib";
import { globalState } from "./state.svelte.ts";

import "@macui/lib/styles/reset.css";
import "libs/ui/svelte/styles/mac-panels.css";
import { configureMacPanel } from "libs/ui/svelte/utils/macPanel";
import { trackFrostedSurfaces } from "libs/ui/svelte/utils/frostedSurfaces";

const root = document.getElementById("root")!;

const widget = Widget.getCurrent();
await widget.init({
  closeOnHide: false,
  autoSizeByContent: root,
  beforePopupShow: (payload) => globalState.prepareShow(payload),
});
await configureMacPanel(widget);

mount(App, {
  target: root,
});
trackFrostedSurfaces(".mac-frosted-surface", true);
