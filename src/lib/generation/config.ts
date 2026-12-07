import "server-only";

export interface GenerationConfig {
  apiKey: string | null;
  textModel: string;
  imageModel: string;
  paidImageEnabled: boolean;
}

export function getGenerationConfig(): GenerationConfig {
  return {
    apiKey: process.env.GEMINI_API_KEY?.trim() || null,
    textModel:
      process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.1-flash-lite",
    imageModel:
      process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-nano-banana-2.1",
    paidImageEnabled: process.env.ENABLE_PAID_IMAGE_GENERATION === "true",
  };
}
