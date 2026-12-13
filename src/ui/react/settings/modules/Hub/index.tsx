import type { WidgetId } from "@macui/lib/types";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useLocation } from "react-router";
import { Icon } from "libs/ui/react/components/Icon";
import { monitors } from "../../state/system";
import { WidgetSettings } from "../resources/Widget/View";
import { DesktopGlassSettings } from "../resources/Widget/DesktopGlass";
import { AllWallpapersView } from "../resources/Wallpapers/AllView";
import { General } from "../general/infra";
import { Colors } from "../general/infra/Colors";
import { Shortcuts, WidgetShortcuts } from "../shortcuts/infrastructure";
import { DeveloperTools } from "../developer/infra";
import { Information } from "../extras/infrastructure";
import { GlassMode } from "../../components/header/GlassMode";
import { SettingsGroup, SettingsOption } from "../../components/SettingsBox";
import { WidgetSettingsModal } from "../ByMonitor/infra/WidgetSettingsModal";
import { WallpaperSettingsModal } from "../ByMonitor/infra/WallpaperSettingsModal";
import { currentPage } from "./catalog";
import cs from "./index.module.css";

function DisplayOverrides({ id }: { id: string }) {
  const { t } = useTranslation();
  if (monitors.value.length < 2 || !["weg", "fancy-toolbar", "wallpaper-manager"].includes(id)) return null;
  return (
    <SettingsGroup title={t("preferences.displays")} icon="TbDevices">
      {monitors.value.map(({ id: monitorId, name }) => {
        const title = (name || monitorId) + " · " + t(`preferences.groups.${id}`);
        return (
          <SettingsOption
            key={monitorId}
            label={name || monitorId}
            action={id === "wallpaper-manager"
              ? <WallpaperSettingsModal monitorId={monitorId} title={title} />
              : <WidgetSettingsModal widgetId={`@macui/${id}` as WidgetId} monitorId={monitorId} title={title} />}
          />
        );
      })}
    </SettingsGroup>
  );
}

function Contents({ id }: { id: string }) {
  const { t } = useTranslation();
  switch (id) {
    case "appearance":
      return (
        <>
          <GlassMode />
          <Colors />
          <div className={cs.related}>
            <Link to="/wallpapers">
              <Icon iconName="TbPhoto" />
              {t("preferences.wallpapers")}
              <Icon iconName="TbChevronRight" />
            </Link>
            <Link to="/dock?section=material">
              <Icon iconName="TbDroplet" />
              {t("desktop_glass.title")}
              <Icon iconName="TbChevronRight" />
            </Link>
          </div>
        </>
      );
    case "material":
      return <DesktopGlassSettings />;
    case "wallpapers":
      return <AllWallpapersView />;
    case "general":
      return <General />;
    case "performance":
      return <General performance />;
    case "developer":
      return <DeveloperTools />;
    case "shortcuts":
      return <Shortcuts />;
    case "extras":
      return <Information />;
    default:
      return (
        <>
          <WidgetSettings widgetId={`@macui/${id}` as WidgetId} />
          {id === "apps-menu" && <WidgetShortcuts widgetId={`@macui/${id}` as WidgetId} />}
          <DisplayOverrides id={id} />
        </>
      );
  }
}

export function Hub() {
  const { pathname, search } = useLocation();
  const { t } = useTranslation();
  const page = currentPage(pathname);
  const query = new URLSearchParams(search);
  const legacy = query.get("section");
  if (!page) return <Navigate to="/" replace />;
  if (pathname === "/appearance" && (legacy === "wallpapers" || legacy === "wallpaper-manager")) {
    return <Navigate to={"/wallpapers" + search} replace />;
  }
  if (pathname === "/toolbar" && legacy === "flyouts") {
    query.delete("section");
    return <Navigate to={{ pathname: "/notifications", search: query.toString() }} replace />;
  }
  return (
    <div className={cs.hub}>
      <h1>{t(`preferences.${page.key}`)}</h1>
      {page.groups.map((id) => (
        <section
          key={id}
          data-section={id}
          data-settings-flow
          className={cs.flow}
          aria-label={page.groups.length > 1 ? t(`preferences.groups.${id}`) : t(`preferences.${page.key}`)}
        >
          {["performance", "developer", "wallpapers", "shortcuts"].includes(id) && (
            <h2 className={cs.groupTitle}>{t(`preferences.groups.${id}`)}</h2>
          )}
          <Contents id={id} />
        </section>
      ))}
    </div>
  );
}
