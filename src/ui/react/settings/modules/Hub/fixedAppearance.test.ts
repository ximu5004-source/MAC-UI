import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

test("the sidebar offers wallpaper, notification and appearance pages", () => {
  const routing = source("../../router.tsx");
  const hub = source("./index.tsx");
  const catalog = source("./catalog.ts");
  assert.match(catalog, /route: "\/wallpapers".*groups: \["wallpaper-manager", "wallpapers"\]/);
  assert.match(catalog, /route: "\/notifications".*"flyouts"/);
  assert.match(hub, /page\.groups\.map\(/);
  assert.match(hub, /case "wallpapers":\s+return <AllWallpapersView/);
  assert.match(hub, /case "material":\s+return <DesktopGlassSettings/);
  assert.match(routing, /path="theme" element=\{<Navigate to="\/appearance" replace/);
  assert.match(routing, /path="resources\/\*" element=\{<Navigate to="\/wallpapers\?section=wallpapers" replace/);
});

test("navigation and search only include current settings", () => {
  const hub = source("./index.tsx");
  const catalog = source("./catalog.ts");
  const resources = source("../../state/resources.ts");
  assert.doesNotMatch(hub + catalog, /AppsConfiguration|SettingsByMonitor|apps_configurations|themes\.value|iconPacks\.value/);
  assert.doesNotMatch(resources, /StateGetThemes|StateThemesChanged|StateGetIconPacks|StateIconPacksChanged/);
  assert.match(catalog, /"\/specific_apps": "\/system"/);
  assert.match(catalog, /"\/monitors": "\/system"/);
  assert.match(catalog, /!w\.hidden \|\| widgetGroups\[w\.id\]/);
});

test("appearance and contrast can be selected independently without changing the Windows theme", () => {
  const mode = source("../../state/colorScheme.ts");
  const app = source("../../app.tsx");
  const controls = source("../../components/header/GlassMode.tsx");
  assert.match(mode, /"light" \| "dark" \| "auto"/);
  assert.match(mode, /prefers-color-scheme: dark/);
  assert.match(mode, /appearanceMode\.value === "auto" \? systemDark\.value/);
  assert.match(mode, /dataset\.glassContrast = enhancedContrast\.value/);
  assert.match(mode, /\.\.\.settings\.value\.byWidget\[SETTINGS_WIDGET\]/);
  assert.match(app, /dark \? theme\.darkAlgorithm : theme\.defaultAlgorithm/);
  assert.match(controls, /change\(\{ appearanceMode: mode \}\)/);
  assert.doesNotMatch(mode + controls, /SystemSetDarkMode/);
});
