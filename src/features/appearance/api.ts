import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import {
  DEFAULT_APPEARANCE_CONFIG,
  deriveCssVarsFromCore,
  resolveActivePreset,
} from "./presets";
import type { AppearanceConfig, CustomFontEntry, PaletteMode } from "./types";

const CUSTOM_CSS_STYLE_ID = "floral-custom-user-css";
const DEFAULT_SANS_FALLBACK =
  '"HarmonyOS Sans SC", -apple-system, BlinkMacSystemFont, "Microsoft YaHei", system-ui, sans-serif';
const DEFAULT_MONO_FALLBACK =
  '"SF Mono", "Menlo", "JetBrains Mono", "Fira Code", "HarmonyOS Sans SC", monospace';

const loadedFontNames = new Set<string>();

export async function loadAppearanceConfig(): Promise<AppearanceConfig> {
  try {
    const raw = await invoke<string>("custom_appearance_get");
    const parsed = JSON.parse(raw) as Partial<AppearanceConfig>;
    return {
      ...DEFAULT_APPEARANCE_CONFIG,
      ...parsed,
      customPresets: Array.isArray(parsed.customPresets) ? parsed.customPresets : [],
      fonts: {
        ...DEFAULT_APPEARANCE_CONFIG.fonts,
        ...(parsed.fonts ?? {}),
      },
      compareDefaults: {
        ...DEFAULT_APPEARANCE_CONFIG.compareDefaults,
        ...(parsed.compareDefaults ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_APPEARANCE_CONFIG };
  }
}

export async function saveAppearanceConfig(config: AppearanceConfig): Promise<void> {
  await invoke("custom_appearance_save", {
    content: JSON.stringify(config, null, 2),
  });
}

export async function loadCustomCss(): Promise<string> {
  return invoke<string>("custom_css_get");
}

export async function getCustomCssPath(): Promise<string> {
  return invoke<string>("custom_css_path");
}

export async function listCustomFonts(): Promise<CustomFontEntry[]> {
  return invoke<CustomFontEntry[]>("custom_fonts_list");
}

export async function chooseAndImportFont(): Promise<CustomFontEntry | null> {
  const path = await open({
    multiple: false,
    directory: false,
    filters: [{ name: "Fonts", extensions: ["ttf", "otf", "woff2", "woff"] }],
  });
  if (typeof path !== "string") return null;
  const entry = await invoke<CustomFontEntry>("custom_fonts_import", { sourcePath: path });
  await registerCustomFonts([entry]);
  return entry;
}

export async function readExternalTextSafe(path: string): Promise<string> {
  return invoke<string>("read_external_text_safe", { path });
}

export async function registerCustomFonts(fonts: CustomFontEntry[]): Promise<void> {
  if (typeof FontFace === "undefined" || typeof document === "undefined") return;
  await Promise.all(
    fonts.map(async (font) => {
      if (loadedFontNames.has(font.name)) return;
      try {
        const url = convertFileSrc(font.path);
        const face = new FontFace(font.name, `url("${url}")`);
        const loaded = await face.load();
        document.fonts.add(loaded);
        loadedFontNames.add(font.name);
      } catch (error) {
        console.error(`failed to load custom font ${font.name}:`, error);
      }
    }),
  );
}

export async function injectCustomCss(): Promise<void> {
  try {
    const css = await loadCustomCss();
    let styleEl = document.getElementById(CUSTOM_CSS_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = CUSTOM_CSS_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = css;
  } catch (error) {
    console.error("failed to inject custom.css:", error);
  }
}

export function applyAppearanceToDocument(
  config: AppearanceConfig,
  resolvedMode?: PaletteMode,
): void {
  const root = document.documentElement;
  const mode: PaletteMode =
    resolvedMode ?? (root.getAttribute("data-theme") === "dark" ? "dark" : "light");

  const preset = resolveActivePreset(config, mode);
  const vars = deriveCssVarsFromCore(preset.core, mode, preset.overrides);

  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }

  root.style.setProperty(
    "--app-scrollbar-width",
    `${Math.max(2, Math.min(10, config.scrollbarWidth))}px`,
  );
  root.style.setProperty(
    "--app-scrollbar-opacity",
    String(Math.max(0.1, Math.min(0.9, config.scrollbarOpacity))),
  );
  root.style.setProperty("--app-split-divider-opacity", config.splitDividerVisible ? "1" : "0");

  const uiStack = config.fonts.uiFont
    ? `"${config.fonts.uiFont}", ${DEFAULT_SANS_FALLBACK}`
    : DEFAULT_SANS_FALLBACK;
  const editorStack = config.fonts.editorFont
    ? `"${config.fonts.editorFont}", ${DEFAULT_SANS_FALLBACK}`
    : uiStack;
  const previewStack = config.fonts.previewFont
    ? `"${config.fonts.previewFont}", ${DEFAULT_SANS_FALLBACK}`
    : uiStack;
  const monoStack = config.fonts.monoFont
    ? `"${config.fonts.monoFont}", ${DEFAULT_MONO_FALLBACK}`
    : DEFAULT_MONO_FALLBACK;

  root.style.setProperty("--font-display", uiStack);
  root.style.setProperty("--font-body", uiStack);
  root.style.setProperty("--font-editor", editorStack);
  root.style.setProperty("--font-preview", previewStack);
  root.style.setProperty("--font-mono", monoStack);
}
