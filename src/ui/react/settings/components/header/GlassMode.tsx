import { signal } from "@preact/signals";
import { Switch } from "antd";
import { useTranslation } from "react-i18next";
import { Icon } from "libs/ui/react/components/Icon";
import { appearanceMode, enhancedContrast, updateAppearance } from "../../state/colorScheme";
import { hasChanges, saveSettings } from "../../state/mod";
import { SettingsGroup, SettingsOption } from "../SettingsBox";
import cs from "./index.module.css";

const saving = signal(false);
const modes = [
  ["light", "TbSun"],
  ["dark", "TbMoon"],
  ["auto", "TbSunMoon"],
] as const;

async function change(patch: Parameters<typeof updateAppearance>[0]) {
  if (saving.value) return;
  const pending = hasChanges.value;
  updateAppearance(patch);
  if (pending) return;
  saving.value = true;
  try {
    await saveSettings();
  } finally {
    saving.value = false;
  }
}

export function GlassMode({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const choices = (
    <div className={compact ? cs.quickModes : cs.modes} role="group" aria-label={t("preferences.appearance")}>
      {modes.map(([mode, icon]) => {
        const label = t(`preferences.modes.${mode}`);
        return (
          <button
            type="button"
            key={mode}
            data-mode={mode}
            aria-pressed={appearanceMode.value === mode}
            title={label}
            aria-label={compact ? t("preferences.useMode", { mode: label }) : label}
            disabled={saving.value}
            onClick={() => mode !== appearanceMode.value && void change({ appearanceMode: mode })}
          >
            {compact ? <Icon iconName={icon} size={17} /> : (
              <>
                <div className={cs.sample} aria-hidden="true">
                  <div className={cs.sampleWindow}>
                    <span />
                    <span />
                    <span />
                  </div>
                  <div className={cs.samplePanel}>
                    <i />
                    <i />
                    <i />
                  </div>
                  <div className={cs.sampleDock} />
                </div>
                <span>{label}</span>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
  if (compact) return choices;
  return (
    <SettingsGroup title={t("preferences.mode")} icon="TbSunMoon">
      {choices}
      <p className={cs.hint}>{t("preferences.autoHint")}</p>
      <SettingsOption
        label={t("mac_local.contrast_glass")}
        description={t("preferences.contrastHint")}
        action={
          <Switch
            aria-label={t("mac_local.contrast_glass")}
            checked={enhancedContrast.value}
            disabled={saving.value}
            onChange={(value) => void change({ colorScheme: value ? "dark" : "light" })}
          />
        }
      />
    </SettingsGroup>
  );
}
