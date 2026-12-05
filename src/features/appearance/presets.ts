import chroma from "chroma-js";
import type { AppearanceConfig, CorePalette, PaletteMode, ThemePreset } from "./types";

export const BUILTIN_PRESETS: ThemePreset[] = [
  {
    id: "bamboo-mist",
    name: "竹雾浅绿",
    mode: "light",
    builtIn: true,
    core: {
      canvas: "#f7fbf8",
      surface: "#ebf3ee",
      ink: "#1a241e",
      accent: "#2d6a4f",
    },
  },
  {
    id: "snow-slate",
    name: "素雪冷白",
    mode: "light",
    builtIn: true,
    core: {
      canvas: "#ffffff",
      surface: "#f2f5f8",
      ink: "#181d24",
      accent: "#3b6ea5",
    },
  },
  {
    id: "xuan-paper",
    name: "宣纸竹韵",
    mode: "light",
    builtIn: true,
    core: {
      canvas: "#ffffff",
      surface: "#f6f3ec",
      ink: "#1a1a18",
      accent: "#2d5a3d",
    },
  },
  {
    id: "blue-iris-dark",
    name: "蓝鸢深空",
    mode: "dark",
    builtIn: true,
    core: {
      canvas: "#14171c",
      surface: "#1a1e25",
      ink: "#e2e7f0",
      accent: "#5b9bd5",
    },
  },
  {
    id: "ice-night-dark",
    name: "墨夜冰青",
    mode: "dark",
    builtIn: true,
    core: {
      canvas: "#101419",
      surface: "#161c24",
      ink: "#dce6ee",
      accent: "#4fa8c5",
    },
  },
];

export const DEFAULT_APPEARANCE_CONFIG: AppearanceConfig = {
  activeLightPresetId: "bamboo-mist",
  activeDarkPresetId: "blue-iris-dark",
  customPresets: [],
  scrollbarWidth: 3,
  scrollbarOpacity: 0.35,
  splitDividerVisible: true,
  compactSidebar: false,
  fonts: {
    uiFont: "",
    editorFont: "",
    previewFont: "",
    monoFont: "",
  },
  compareDefaults: {
    syncScroll: true,
    showDiff: false,
    allowEdit: true,
  },
};

function safeColor(hex: string, fallback: string) {
  try {
    return chroma(hex);
  } catch {
    return chroma(fallback);
  }
}

export function deriveCssVarsFromCore(
  core: CorePalette,
  mode: PaletteMode,
  overrides?: Record<string, string>,
): Record<string, string> {
  const isDark = mode === "dark";
  const canvas = safeColor(core.canvas, isDark ? "#14171c" : "#f7fbf8");
  const surface = safeColor(core.surface, isDark ? "#1a1e25" : "#ebf3ee");
  const ink = safeColor(core.ink, isDark ? "#e2e7f0" : "#1a241e");
  const accent = safeColor(core.accent, isDark ? "#5b9bd5" : "#2d6a4f");

  const paperWarm = isDark
    ? chroma.mix(surface, ink, 0.06, "lab").hex()
    : chroma.mix(surface, ink, 0.04, "lab").hex();
  const paperDeep = isDark
    ? chroma.mix(surface, ink, 0.14, "lab").hex()
    : chroma.mix(surface, ink, 0.11, "lab").hex();

  const inkSoft = chroma.mix(ink, canvas, isDark ? 0.2 : 0.18, "lab").hex();
  const inkFaint = chroma.mix(ink, canvas, isDark ? 0.45 : 0.48, "lab").hex();
  const inkGhost = chroma.mix(ink, canvas, isDark ? 0.62 : 0.65, "lab").hex();
  const stone = chroma.mix(ink, canvas, isDark ? 0.42 : 0.36, "lab").hex();

  const accentLight = isDark ? accent.brighten(0.45).hex() : accent.brighten(0.35).hex();
  const accentMist = isDark
    ? chroma.mix(canvas, accent, 0.18, "lab").hex()
    : chroma.mix(canvas, accent, 0.12, "lab").hex();
  const accentGlow = isDark
    ? chroma.mix(canvas, accent, 0.28, "lab").hex()
    : chroma.mix(canvas, accent, 0.22, "lab").hex();

  const vars: Record<string, string> = {
    "--color-cloud": canvas.hex(),
    "--color-paper": surface.hex(),
    "--color-paper-warm": paperWarm,
    "--color-paper-deep": paperDeep,
    "--color-ink": ink.hex(),
    "--color-ink-soft": inkSoft,
    "--color-ink-faint": inkFaint,
    "--color-ink-ghost": inkGhost,
    "--color-stone": stone,
    "--color-bamboo": accent.hex(),
    "--color-bamboo-light": accentLight,
    "--color-bamboo-mist": accentMist,
    "--color-bamboo-glow": accentGlow,
    "--color-shadow": isDark ? "rgba(0, 0, 0, 0.32)" : "rgba(20, 26, 22, 0.05)",
    "--color-shadow-deep": isDark ? "rgba(0, 0, 0, 0.55)" : "rgba(20, 26, 22, 0.11)",
    "--color-danger-bg": isDark ? "rgba(220, 38, 38, 0.16)" : "#fef2f2",
  };

  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (k.startsWith("--") && v.trim()) {
        vars[k] = v.trim();
      }
    }
  }

  return vars;
}

export function getAllPresets(config: AppearanceConfig): ThemePreset[] {
  return [...BUILTIN_PRESETS, ...config.customPresets];
}

export function resolveActivePreset(
  config: AppearanceConfig,
  resolvedMode: PaletteMode,
): ThemePreset {
  const all = getAllPresets(config);
  const targetId =
    resolvedMode === "dark" ? config.activeDarkPresetId : config.activeLightPresetId;
  return (
    all.find((p) => p.id === targetId) ??
    BUILTIN_PRESETS.find((p) => p.mode === resolvedMode) ??
    BUILTIN_PRESETS[0]
  );
}
