/**
 * Generation is intentionally not implemented in Phase 1.
 * Smart Design stays available for a later phase. AI Creative stays off.
 */
export type GenerationMode = "smart-design" | "ai-creative";

export interface GenerationProvider {
  id: GenerationMode;
  label: string;
  enabled: boolean;
  model: string;
}

export const generationProviders: readonly GenerationProvider[] = [
  {
    id: "smart-design",
    label: "Smart Design",
    enabled: true,
    model: "gemini-3.1-flash-lite",
  },
  {
    id: "ai-creative",
    label: "AI Creative",
    enabled: false,
    model: "gemini-nano-banana-2.1",
  },
];
