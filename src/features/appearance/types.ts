export type PaletteMode = "light" | "dark";

export interface CorePalette {
  canvas: string;
  surface: string;
  ink: string;
  accent: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  mode: PaletteMode;
  builtIn?: boolean;
  core: CorePalette;
  overrides?: Record<string, string>;
}

export interface FontConfig {
  uiFont: string;
  editorFont: string;
  previewFont: string;
  monoFont: string;
}

export interface AppearanceConfig {
  activeLightPresetId: string;
  activeDarkPresetId: string;
  customPresets: ThemePreset[];
  scrollbarWidth: number;
  scrollbarOpacity: number;
  splitDividerVisible: boolean;
  compactSidebar: boolean;
  fonts: FontConfig;
  compareDefaults: {
    syncScroll: boolean;
    showDiff: boolean;
    allowEdit: boolean;
  };
}

export interface CustomFontEntry {
  name: string;
  fileName: string;
  path: string;
}
