import { useTranslation } from "react-i18next";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Icon } from "libs/ui/react/components/Icon";
import { DOCK_SIZE_MAX, DOCK_SIZE_MIN, normalizeDockSize } from "libs/ui/utils/dockSize";
import { dockLens, dockMotionDefaults, dockMotionLimits, normalizeDockMotion, type DockMotion } from "libs/ui/utils/dockMotion";
import cs from "./dock-size.module.css";

const icons = ["RiFolder3Fill", "RiCompass3Fill", "RiImageFill", "RiApps2Fill", "RiSettings3Fill"] as const;
const keys = Object.keys(dockMotionLimits) as (keyof DockMotion)[];

export function DockSizeControl({ value, onChange, position = "Bottom", motion = dockMotionDefaults, onMotionChange }: {
  value: number;
  onChange: (value: number) => void;
  position?: string;
  motion?: Partial<DockMotion>;
  onMotionChange?: (patch: Partial<DockMotion>) => void;
}) {
  const { t } = useTranslation();
  const size = normalizeDockSize(value);
  const options = normalizeDockMotion(motion);
  const vertical = position === "Left" || position === "Right";
  const tile = size * .31 + 6;
  const cells = icons.map((_, i) => ({ center: (tile + 6) * (i - 2), width: tile, icon: true }));
  const [cursor, setCursor] = useState<number | null>(null);
  const lens = cursor === null ? [] : dockLens(cells, cursor, tile, 9, options);
  const preview = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function play(bounce?: number) {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    window.clearTimeout(timer.current);
    setCursor(0);
    timer.current = window.setTimeout(() => setCursor(null), 850);
    const target = preview.current?.children[2];
    if (!target || bounce === undefined) return;
    const distance = (position === "Bottom" || position === "Right" ? -1 : 1) * bounce + "%";
    target.getAnimations().filter(animation => animation.id === "dock-preview-hop").forEach(animation => animation.cancel());
    if (bounce > 0) {
      target.animate([
        { translate: "0 0", easing: "cubic-bezier(.2,.65,.38,1)" },
        { translate: vertical ? distance + " 0" : "0 " + distance, easing: "cubic-bezier(.6,0,.85,.45)" },
        { translate: "0 0" },
      ], { duration: 625, id: "dock-preview-hop" });
    }
  }

  function display(key: keyof DockMotion) {
    if (key === "hoverDuration") return options[key] + " ms";
    if (key === "hoverRange") return Math.round(size * options[key] / 100) + " px";
    if (key === "hoverMagnification") return (options[key] / 100).toFixed(2) + "×";
    return options[key] + "%";
  }

  return (
    <div className={cs.control} data-setting>
      <div className={cs.preview}>
        <button className={cs.previewLabel} type="button" onClick={() => play(options.launchBounceHeight)}>
          <Icon iconName="RiPlayFill" size={14} />
          {t("weg.motion.preview")}
        </button>
        <div className={cs.previewWindow} aria-hidden="true">
          <i />
          <i />
          <i />
          <span />
        </div>
        <div
          className={cs.dock}
          ref={preview}
          aria-hidden="true"
          data-dock-preview
          data-side={position}
          data-active={cursor !== null}
          onPointerMove={event => {
            const bar = event.currentTarget;
            const rect = bar.getBoundingClientRect();
            const fraction = vertical ? (event.clientY - rect.top) / rect.height : (event.clientX - rect.left) / rect.width;
            window.clearTimeout(timer.current);
            setCursor((fraction - .5) * (vertical ? bar.offsetHeight : bar.offsetWidth));
          }}
          onPointerLeave={() => setCursor(null)}
          style={{
            "--preview-size": tile + "px",
            "--duration": options.hoverDuration + "ms",
            "--vertical-scale": Math.min(1, 120 / (tile * icons.length + 42)),
          } as CSSProperties}
        >
          {icons.map((icon, index) => (
            <span key={icon} className={cs.appIcon} data-color={index}
              style={{ transform: lens[index]
                ? `translate${vertical ? "Y" : "X"}(${lens[index].offset}px) scale(${lens[index].scale})`
                : undefined }}>
              <Icon iconName={icon} />
            </span>
          ))}
        </div>
      </div>
      <div className={cs.adjustment}>
        <div className={cs.heading}>
          <label htmlFor="dock-size">{t("weg.overall_size")}</label>
          <output htmlFor="dock-size">
            {size}
            <small>px</small>
          </output>
        </div>
        <input
          id="dock-size"
          type="range"
          min={DOCK_SIZE_MIN}
          max={DOCK_SIZE_MAX}
          step={1}
          value={size}
          aria-valuetext={`${size} px`}
          aria-describedby="dock-size-hint"
          onChange={(event) => onChange(normalizeDockSize(event.currentTarget.valueAsNumber))}
        />
        <div className={cs.ends} aria-hidden="true">
          <span>{t("weg.size_small")}</span>
          <span>{t("weg.size_large")}</span>
        </div>
      </div>
      {onMotionChange && (
        <div className={cs.motion} role="group" aria-label={t("weg.motion.title")}>
          <div className={cs.heading}>
            <h3>{t("weg.motion.title")}</h3>
            <button type="button" onClick={() => onMotionChange(dockMotionDefaults)}
              disabled={keys.every(key => options[key] === dockMotionDefaults[key])}>
              {t("weg.motion.reset")}
            </button>
          </div>
          <div className={cs.sliders}>
            {keys.map(key => {
              const id = "dock-" + key;
              const [min, max] = dockMotionLimits[key];
              const text = display(key);
              return (
                <div key={key} data-setting>
                  <div className={cs.readout}>
                    <label htmlFor={id}>{t("weg.motion." + key)}</label>
                    <output htmlFor={id}>{text}</output>
                  </div>
                  <input type="range" id={id} min={min} max={max} step={key === "hoverDuration" ? 10 : 1}
                    value={options[key]} aria-valuetext={text}
                    onChange={event => {
                      const next = event.currentTarget.valueAsNumber;
                      onMotionChange({ [key]: next });
                      play(key === "launchBounceHeight" ? next : undefined);
                    }} />
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p id="dock-size-hint">{t("weg.motion.hint")}</p>
    </div>
  );
}
