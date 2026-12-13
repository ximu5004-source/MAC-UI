import { Switch } from "antd";
import type { WidgetId } from "@macui/lib/types";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Icon } from "libs/ui/react/components/Icon";
import { EnvConfig } from "../shared/config/infra";
import { appearanceMode, darkAppearance } from "../../state/colorScheme";
import { getWidgetConfig, isWidgetEnabled, patchWidgetConfig } from "../resources/Widget/application";
import { widgetRoute } from "../Hub/catalog";
import cs from "./overview.module.css";

const controls = [
  ["desktop-shell", "TbLayoutGrid", "blue"],
  ["weg", "TbLayoutBottombar", "violet"],
  ["apps-menu", "TbApps", "orange"],
  ["fancy-toolbar", "TbLayoutNavbar", "teal"],
  ["dynamic-island", "TbCapsuleHorizontal", "graphite"],
  ["flyouts", "TbBell", "rose"],
] as const;

function Landscape() {
  const dusk = darkAppearance.value;
  return (
    <svg className={cs.landscape} viewBox="0 0 1040 218" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2=".2" y2="1">
          <stop stopColor={dusk ? "#162345" : "#90bbfb"} />
          <stop offset=".57" stopColor={dusk ? "#4d5086" : "#f0ddf2"} />
          <stop offset="1" stopColor={dusk ? "#945d85" : "#ffce9d"} />
        </linearGradient>
        <linearGradient id="mist">
          <stop stopColor={dusk ? "#222d45" : "#e7f1ff"} />
          <stop offset=".28" stopColor={dusk ? "#222d45ed" : "#e7f1ffed"} />
          <stop offset=".68" stopColor={dusk ? "#222d4500" : "#e7f1ff00"} />
        </linearGradient>
        <linearGradient id="ridge" x2=".75" y2=".65">
          <stop stopColor={dusk ? "#67609c" : "#a4b3ec"} />
          <stop offset="1" stopColor={dusk ? "#15284e" : "#486ec9"} />
        </linearGradient>
        <linearGradient id="near" x2="1" y2=".2">
          <stop stopColor={dusk ? "#303d75" : "#7596e8"} />
          <stop offset="1" stopColor={dusk ? "#0d172c" : "#143c88"} />
        </linearGradient>
      </defs>
      <path fill="url(#sky)" d="M0 0H1040V218H0Z" />
      <path
        fill={dusk ? "#605987" : "#d6c9ed"}
        d="M0 75Q155 21 305 87T523 99C615 57 646 100 723 105Q796 108 879 59T1040 38V218H0Z"
      />
      <path
        fill={dusk ? "#424d80" : "#b5bdec"}
        d="M0 115Q234 68 385 114C495 157 578 58 696 112Q777 148 898 82Q986 44 1040 66V218H0Z"
      />
      <path fill="url(#ridge)" d="M0 117C249 40 351 89 465 127S681 167 798 115C898 72 929 108 1040 32V218H0Z" />
      <path
        fill={dusk ? "#303964" : "#788ede"}
        d="M0 132C167 112 278 65 409 115S615 183 808 151Q965 137 1040 153V218H0Z"
      />
      <path fill="url(#near)" d="M0 142C264 30 382 124 540 185C679 238 782 157 866 132S970 142 1040 89V218H0Z" />
      <path
        fill={dusk ? "#111932" : "#3158b2"}
        opacity=".78"
        d="M0 169C279 113 328 144 531 201Q716 237 839 195Q979 137 1040 158V218H0Z"
      />
      <path fill="url(#mist)" d="M0 0H1040V218H0Z" />
    </svg>
  );
}

export function Home() {
  const { t } = useTranslation();
  const count = controls.filter(([id]) => isWidgetEnabled(`@macui/${id}` as WidgetId)).length;
  const shortcuts = [
    ["appearance", "TbPalette", "/appearance", t(`preferences.modes.${appearanceMode.value}`)],
    ["size", "TbAdjustmentsHorizontal", "/dock", (getWidgetConfig("@macui/weg" as WidgetId)?.size ?? 48) + " px"],
    ["keys", "TbKeyboard", "/windows?section=shortcuts", ""],
    ["wallpapers", "TbPhoto", "/wallpapers?section=wallpapers", ""],
  ] as const;
  return (
    <div className={cs.home}>
      <div className={cs.hero}>
        <Landscape />
        <div className={cs.orb} aria-hidden="true" />
        <div className={cs.copy}>
          <h1>{t("preferences.overview")}</h1>
          <p>{t("preferences.active", { count })}</p>
          <Link to="/appearance">
            {t("preferences.customize")}
            <Icon iconName="TbArrowUpRight" size={16} />
          </Link>
        </div>
      </div>
      <section className={cs.section}>
        <h2>{t("preferences.components")}</h2>
        <div className={cs.controls}>
          {controls.map(([id, icon, tone]) => {
            const widget = `@macui/${id}` as WidgetId;
            const enabled = isWidgetEnabled(widget);
            const name = t(`preferences.groups.${id}`);
            return (
              <div key={id} className={cs.tile} data-setting>
                <Link to={widgetRoute(widget)} aria-label={name}>
                  <span className={cs.icon} data-tone={tone}>
                    <Icon iconName={icon} size={22} />
                  </span>
                  <strong>
                    {name}
                    <Icon iconName="TbChevronRight" size={14} />
                  </strong>
                  <small>{t(`preferences.descriptions.${id}`)}</small>
                </Link>
                <Switch
                  aria-label={t("settings_detail.toggle", { name })}
                  checked={enabled}
                  onChange={(value) => patchWidgetConfig(widget, { enabled: value })}
                />
              </div>
            );
          })}
        </div>
      </section>
      <section className={cs.section}>
        <h2>{t("preferences.common")}</h2>
        <div className={cs.links}>
          {shortcuts.map(([key, icon, route, value]) => (
            <Link key={key} to={route}>
              <Icon iconName={icon} size={19} />
              <span>{t(`preferences.${key}`)}</span>
              <small>{value}</small>
              <Icon iconName="TbChevronRight" size={16} />
            </Link>
          ))}
        </div>
      </section>
      <footer>MAC UI · {EnvConfig.version}</footer>
    </div>
  );
}
