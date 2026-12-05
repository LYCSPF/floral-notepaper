import { useEffect, useMemo, useRef, useState } from "react";
import { emit } from "@tauri-apps/api/event";
import {
  applyAppearanceToDocument,
  chooseAndImportFont,
  getCustomCssPath,
  injectCustomCss,
  listCustomFonts,
  loadAppearanceConfig,
  saveAppearanceConfig,
} from "../features/appearance/api";
import {
  DEFAULT_APPEARANCE_CONFIG,
  getAllPresets,
  resolveActivePreset,
} from "../features/appearance/presets";
import type {
  AppearanceConfig,
  CorePalette,
  CustomFontEntry,
  PaletteMode,
  ThemePreset,
} from "../features/appearance/types";
import { showToast } from "./Toast";

export const APPEARANCE_CHANGED_EVENT = "floral-appearance-changed";

export function AppearanceSettingsSection() {
  const [config, setConfig] = useState<AppearanceConfig>(DEFAULT_APPEARANCE_CONFIG);
  const [fonts, setFonts] = useState<CustomFontEntry[]>([]);
  const [cssPath, setCssPath] = useState("");
  const [editingMode, setEditingMode] = useState<PaletteMode>(() =>
    document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
  );
  const [draftCore, setDraftCore] = useState<CorePalette>(
    resolveActivePreset(DEFAULT_APPEARANCE_CONFIG, "light").core,
  );
  const [presetNameInput, setPresetNameInput] = useState("");
  const [paletteOpen, setPaletteOpen] = useState(false);

  const latestConfigRef = useRef(config);
  latestConfigRef.current = config;

  useEffect(() => {
    void Promise.all([loadAppearanceConfig(), listCustomFonts(), getCustomCssPath()]).then(
      ([loaded, fontList, path]) => {
        setConfig(loaded);
        setFonts(fontList);
        setCssPath(path);
        const mode: PaletteMode =
          document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
        setEditingMode(mode);
        setDraftCore(resolveActivePreset(loaded, mode).core);
      },
    );
    return () => {
      applyAppearanceToDocument(latestConfigRef.current);
    };
  }, []);

  const allPresets = useMemo(
    () => getAllPresets(config).filter((p) => p.mode === editingMode),
    [config, editingMode],
  );

  const activePresetId =
    editingMode === "dark" ? config.activeDarkPresetId : config.activeLightPresetId;

  const commitConfig = (next: AppearanceConfig) => {
    setConfig(next);
    applyAppearanceToDocument(next);
    void saveAppearanceConfig(next);
    void emit(APPEARANCE_CHANGED_EVENT, next);
  };

  const updateDraftColor = (key: keyof CorePalette, value: string) => {
    setDraftCore((prev) => {
      const nextCore = { ...prev, [key]: value };
      const currentResolved: PaletteMode =
        document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      if (currentResolved === editingMode) {
        const previewConfig: AppearanceConfig = {
          ...latestConfigRef.current,
          customPresets: [
            ...latestConfigRef.current.customPresets.filter((p) => p.id !== "__live_preview__"),
            { id: "__live_preview__", name: "__live_preview__", mode: editingMode, core: nextCore },
          ],
          ...(editingMode === "dark"
            ? { activeDarkPresetId: "__live_preview__" }
            : { activeLightPresetId: "__live_preview__" }),
        };
        applyAppearanceToDocument(previewConfig, editingMode);
      }
      return nextCore;
    });
  };

  const handleSelectPreset = (preset: ThemePreset) => {
    const next: AppearanceConfig =
      editingMode === "dark"
        ? { ...config, activeDarkPresetId: preset.id }
        : { ...config, activeLightPresetId: preset.id };
    setDraftCore(preset.core);
    commitConfig(next);
  };

  const handleSaveCustomPreset = () => {
    const name = presetNameInput.trim() || `自定义${editingMode === "dark" ? "深色" : "浅色"}`;
    const existing = config.customPresets.find(
      (p) => p.name === name && p.mode === editingMode,
    );
    const id = existing ? existing.id : `custom-${Date.now()}`;
    const newPreset: ThemePreset = {
      id,
      name,
      mode: editingMode,
      core: { ...draftCore },
    };
    const nextCustom = existing
      ? config.customPresets.map((p) => (p.id === id ? newPreset : p))
      : [...config.customPresets, newPreset];
    const next: AppearanceConfig = {
      ...config,
      customPresets: nextCustom,
      ...(editingMode === "dark" ? { activeDarkPresetId: id } : { activeLightPresetId: id }),
    };
    setPresetNameInput("");
    commitConfig(next);
    showToast(`已保存预设「${name}」`, "info");
  };

  const handleDeleteCustomPreset = (id: string) => {
    const nextCustom = config.customPresets.filter((p) => p.id !== id);
    const next: AppearanceConfig = {
      ...config,
      customPresets: nextCustom,
      activeLightPresetId:
        config.activeLightPresetId === id ? "bamboo-mist" : config.activeLightPresetId,
      activeDarkPresetId:
        config.activeDarkPresetId === id ? "blue-iris-dark" : config.activeDarkPresetId,
    };
    commitConfig(next);
  };

  const handleImportFont = async () => {
    try {
      const entry = await chooseAndImportFont();
      if (!entry) return;
      const updated = await listCustomFonts();
      setFonts(updated);
      showToast(`已导入字体「${entry.name}」`, "info");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "导入字体失败");
    }
  };

  const handleReloadCss = async () => {
    await injectCustomCss();
    showToast("已重新加载 custom.css", "info");
  };

  return (
    <div className="space-y-4 pt-3 border-t border-paper-deep/25">
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-body text-ink-faint">配色预设</label>
          <div className="flex gap-1">
            {(["light", "dark"] as PaletteMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setEditingMode(m);
                  setDraftCore(resolveActivePreset(config, m).core);
                }}
                className={`px-2 py-0.5 rounded text-[10px] cursor-pointer transition-colors ${
                  editingMode === m
                    ? "bg-bamboo-mist text-bamboo font-medium"
                    : "text-ink-ghost hover:text-ink-faint"
                }`}
              >
                {m === "light" ? "浅色板" : "深色板"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {allPresets.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <div
                key={preset.id}
                onClick={() => handleSelectPreset(preset)}
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg border cursor-pointer transition-all ${
                  active
                    ? "border-bamboo bg-bamboo-mist/50"
                    : "border-paper-deep/35 bg-paper-warm/40 hover:border-paper-deep/70"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${preset.core.surface} 50%, ${preset.core.accent} 50%)`,
                    }}
                  />
                  <span className="text-[11px] text-ink-soft truncate">{preset.name}</span>
                </div>
                {!preset.builtIn && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCustomPreset(preset.id);
                    }}
                    className="text-[11px] text-ink-ghost hover:text-red-400 px-1 cursor-pointer"
                    title="删除预设"
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen((v) => !v)}
          className="text-[11px] text-bamboo/80 hover:text-bamboo cursor-pointer"
        >
          {paletteOpen ? "收起自定义调色盘 ▲" : "展开自定义调色盘 ▼"}
        </button>

        {paletteOpen && (
          <div className="p-2.5 rounded-lg bg-paper-warm/45 border border-paper-deep/30 space-y-2.5">
            {(
              [
                ["canvas", "画布底色"],
                ["surface", "侧栏底色"],
                ["ink", "正文墨色"],
                ["accent", "点缀主色"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-ink-faint">{label}</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    value={draftCore[key]}
                    onChange={(e) => updateDraftColor(key, e.target.value)}
                    className="w-7 h-6 rounded border border-paper-deep/40 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={draftCore[key]}
                    onChange={(e) => updateDraftColor(key, e.target.value)}
                    className="w-[74px] h-6 px-1.5 rounded bg-cloud/80 border border-paper-deep/35 text-[11px] font-mono text-ink-soft"
                  />
                </div>
              </div>
            ))}
            <div className="flex gap-1.5 pt-1">
              <input
                type="text"
                value={presetNameInput}
                onChange={(e) => setPresetNameInput(e.target.value)}
                placeholder="预设名称（同名则覆盖）"
                className="flex-1 min-w-0 h-7 px-2 rounded-md bg-cloud/80 border border-paper-deep/35 text-[11px] text-ink"
              />
              <button
                type="button"
                onClick={handleSaveCustomPreset}
                className="h-7 px-2.5 rounded-md bg-bamboo text-cloud text-[11px] hover:bg-bamboo-light cursor-pointer shrink-0"
              >
                存为预设
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-2">
        <label className="block text-[11px] font-body text-ink-faint">滚动条与分界线</label>
        <div className="flex items-center gap-3 h-9 rounded-lg px-2.5 bg-paper-warm/45 border border-paper-deep/25">
          <span className="text-[11px] text-ink-faint w-14">滚动条宽</span>
          <input
            type="range"
            min={2}
            max={8}
            step={1}
            value={config.scrollbarWidth}
            onChange={(e) =>
              commitConfig({ ...config, scrollbarWidth: Number(e.target.value) })
            }
            className="flex-1 h-1 accent-bamboo cursor-pointer"
          />
          <span className="text-[11px] font-mono text-ink-soft w-8 text-right">
            {config.scrollbarWidth}px
          </span>
        </div>
        <label className="flex items-center justify-between h-9 rounded-lg px-2.5 bg-paper-warm/45 border border-paper-deep/25 cursor-pointer">
          <span className="text-[12px] text-ink-soft">分栏常驻淡分界线</span>
          <input
            type="checkbox"
            checked={config.splitDividerVisible}
            onChange={(e) =>
              commitConfig({ ...config, splitDividerVisible: e.target.checked })
            }
            className="accent-bamboo cursor-pointer"
          />
        </label>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-body text-ink-faint">字体库（custom/fonts）</label>
          <button
            type="button"
            onClick={() => void handleImportFont()}
            className="h-6 px-2.5 rounded-md border border-paper-deep/45 text-[11px] text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50 cursor-pointer"
          >
            导入字体文件
          </button>
        </div>

        {(
          [
            ["uiFont", "界面字体"],
            ["editorFont", "编辑正文"],
            ["previewFont", "预览正文"],
            ["monoFont", "等宽代码"],
          ] as const
        ).map(([key, label]) => (
          <div
            key={key}
            className="flex items-center justify-between gap-2 h-8 px-2.5 rounded-lg bg-paper-warm/45 border border-paper-deep/25"
          >
            <span className="text-[11px] text-ink-faint shrink-0">{label}</span>
            <select
              value={config.fonts[key]}
              onChange={(e) =>
                commitConfig({
                  ...config,
                  fonts: { ...config.fonts, [key]: e.target.value },
                })
              }
              className="flex-1 min-w-0 text-[11px] text-ink-soft bg-transparent text-right cursor-pointer"
            >
              <option value="">默认内置</option>
              {fonts.map((f) => (
                <option key={f.fileName} value={f.name}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        ))}
      </section>

      <section className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-[11px] font-body text-ink-faint">外置自定义样式</label>
          <button
            type="button"
            onClick={() => void handleReloadCss()}
            className="h-6 px-2.5 rounded-md border border-paper-deep/45 text-[11px] text-ink-faint hover:text-bamboo hover:bg-bamboo-mist/50 cursor-pointer"
          >
            重载 custom.css
          </button>
        </div>
        {cssPath && (
          <p className="text-[10px] font-mono text-ink-ghost break-all select-text">{cssPath}</p>
        )}
      </section>
    </div>
  );
}
