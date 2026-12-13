import { useLayoutEffect, useRef } from "preact/hooks";
import { useEffect, useState } from "react";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { settingsDialogs } from "../SettingsDialogs";
import { useTranslation } from "react-i18next";
import { hasChanges, restoreToLastSaved } from "../../state/mod";
import { NavLink, Outlet, useLocation } from "react-router";
import { Icon } from "libs/ui/react/components/Icon";
import { sections } from "../../modules/Hub/catalog";
import { SettingsSearch } from "../navigation";
import { QuitButton } from "../header/QuitButton";

import { Header } from "../header/index.tsx";
import { trackFrostedSurfaces } from "libs/ui/svelte/utils/frostedSurfaces";
import cs from "./index.module.css";

export function Layout() {
  const { t } = useTranslation();
  const location = useLocation();
  const contentRef = useRef<HTMLDivElement>(null);
  const params = new URLSearchParams(location.search);
  const find = params.get("find");
  const section = params.get("section");
  const resourceId = params.get("id");
  const [collapsed, setCollapsed] = useState(false);
  const collapseLabel = t(collapsed ? "preferences.expand" : "preferences.collapse");

  useEffect(() => {
    const frost = trackFrostedSurfaces(".mac-settings-surface");
    return () => frost.dispose();
  }, []);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const groups = Array.from(content.querySelectorAll<HTMLElement>("[data-section]"));
    const target = groups.find((group) => group.dataset.section === section);
    if (find) {
      const match = Array.from(
        (target ?? content).querySelectorAll<HTMLElement>("[data-setting], summary, label, h3, button, h2"),
      )
        .filter((node) => node.textContent?.toLocaleLowerCase().includes(find.toLocaleLowerCase()))
        .sort((a, b) => (a.textContent?.length ?? 0) - (b.textContent?.length ?? 0))[0];
      if (match) {
        let parent = match.parentElement;
        while (parent) {
          if (parent instanceof HTMLDetailsElement) parent.open = true;
          parent = parent.parentElement;
        }
        if (match.tabIndex < 0) match.tabIndex = -1;
        match.focus({ preventScroll: true });
        match.scrollIntoView({ block: "center", behavior: "instant" });
        return;
      }
    }
    if (target && target !== groups[0]) {
      target.scrollIntoView({ block: "start", behavior: "instant" });
    } else {
      content.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [location.key, location.pathname, find, section, resourceId]);

  useEffect(() => {
    let disposed = false, prompting = false;
    let unlisten: (() => void) | undefined;
    const window = getCurrentWebviewWindow();
    void window.onCloseRequested((event) => {
      if (!hasChanges.value) return;
      event.preventDefault();
      if (prompting) return;
      prompting = true;
      settingsDialogs.confirm({
        title: t("mac_ui.unsaved"),
        content: t("mac_ui.unsaved_hint"),
        centered: true,
        okText: t("mac_ui.discard"),
        cancelText: t("mac_ui.keep_editing"),
        okButtonProps: { danger: true },
        onOk: async () => {
          restoreToLastSaved();
          await window.destroy();
        },
        afterClose: () => {
          prompting = false;
        },
      });
    }).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    });
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [t]);

  return (
    <div className={`${cs.layout} mac-settings-surface`} data-collapsed={collapsed}>
      <aside className={cs.sidebar}>
        <div className={cs.brand} data-tauri-drag-region>
          <img src="./mac-ui.svg" width="29" height="29" alt="" />
          <strong>MAC UI</strong>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            title={collapseLabel}
            aria-label={collapseLabel}
            aria-expanded={!collapsed}
          >
            <Icon iconName={collapsed ? "TbLayoutSidebarRightExpand" : "TbLayoutSidebarLeftCollapse"} size={19} />
          </button>
        </div>
        <SettingsSearch />
        <nav className={cs.categories} data-settings-nav aria-label={t("mac_ui.navigation")}>
          {sections.map(({ route, icon, key }) => (
            <NavLink
              key={route}
              to={route}
              end
              title={t(`preferences.${key}`)}
              aria-label={t(`preferences.${key}`)}
              data-key={key}
            >
              <Icon iconName={icon} size={19} />
              <span>{t(`preferences.${key}`)}</span>
            </NavLink>
          ))}
        </nav>
        <QuitButton />
      </aside>
      <Header />
      <main ref={contentRef} className={cs.content} id="settings-content">
        <div key={location.pathname} className={cs.page}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
