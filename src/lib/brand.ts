/**
 * Provisional GoFloaters brand values taken from the public website CSS.
 * They are not official brand guidelines. Swap colours, fonts, or the logo
 * here and the dashboard, prompts, and renderers should keep reading this file.
 */
export const designThemeIds = ["light", "dark", "golden"] as const;

export type DesignThemeId = (typeof designThemeIds)[number];

export const designLayoutIds = ["minimal", "photo-focused", "bold"] as const;

export type DesignLayoutId = (typeof designLayoutIds)[number];

export const designFontIds = ["DM Sans", "Inter"] as const;

export type DesignFontId = (typeof designFontIds)[number];

export interface DesignTheme {
  id: DesignThemeId;
  label: string;
  background: string;
  foreground: string;
  muted: string;
  accent: string;
  headline: string;
}

export const brand = {
  name: "GoFloaters",
  provisional: true,
  tone: "Friendly, modern, professional and approachable; locally aware, concise, upbeat and never pushy",
  colors: {
    primary: "#FFCA5A",
    secondary: "#000000",
    background: "#FFFFFF",
    text: "#212529",
    muted: "#6C757D",
    light: "#F8F9FA",
    dark: "#343A40",
  },
  ui: {
    navy: "#10182D",
    teal: "#17859B",
    border: "#E6EAF0",
  },
  fonts: {
    primary: "DM Sans",
    secondary: "Inter",
    fallback: "sans-serif",
  },
  presets: {
    layouts: designLayoutIds,
    fonts: designFontIds,
  },
  logo: {
    path: "/logo.png",
    alt: "GoFloaters",
  },
  themes: {
    light: {
      id: "light",
      label: "Light",
      background: "#FFFFFF",
      foreground: "#212529",
      muted: "#6C757D",
      accent: "#FFCA5A",
      headline: "#000000",
    },
    dark: {
      id: "dark",
      label: "Dark",
      background: "#343A40",
      foreground: "#FFFFFF",
      muted: "#F8F9FA",
      accent: "#FFCA5A",
      headline: "#FFFFFF",
    },
    golden: {
      id: "golden",
      label: "Golden",
      background: "#FFCA5A",
      foreground: "#000000",
      muted: "#212529",
      accent: "#000000",
      headline: "#000000",
    },
  } satisfies Record<DesignThemeId, DesignTheme>,
} as const;

export const designThemes: readonly DesignTheme[] = designThemeIds.map(
  (id) => brand.themes[id],
);

export function brandCssVariables(): Record<`--${string}`, string> {
  return {
    "--gf-primary": brand.colors.primary,
    "--gf-secondary": brand.colors.secondary,
    "--gf-background": brand.colors.background,
    "--gf-text": brand.colors.text,
    "--gf-muted": brand.colors.muted,
    "--gf-light": brand.colors.light,
    "--gf-dark": brand.colors.dark,
    "--gf-navy": brand.ui.navy,
    "--gf-teal": brand.ui.teal,
    "--gf-border": brand.ui.border,
  };
}
