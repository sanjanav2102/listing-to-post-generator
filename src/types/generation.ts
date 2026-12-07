import type {
  DesignFontId,
  DesignLayoutId,
  DesignThemeId,
} from "@/lib/brand";

export interface PostDesign {
  listingId: string;
  headline: string;
  caption: string;
  cta: string;
  selectedPhotoIndex: number;
  layout: DesignLayoutId;
  theme: DesignThemeId;
  font: DesignFontId;
  hashtags: string[];
}

export interface ChannelCaptions {
  instagram: string;
  linkedin: string;
}

export type GenerationMode = "smart-design" | "ai-creative";

export interface SmartDesignResponse {
  provider: "smart-design";
  model: string;
  designs: PostDesign[];
  channelCaptions: ChannelCaptions;
}

export interface CreativeImage {
  mimeType: string;
  data: string;
}

export interface AICreativeResponse {
  provider: "ai-creative";
  model: string;
  listingId: string;
  design: PostDesign;
  image: CreativeImage;
}

export type GenerateResponse = SmartDesignResponse | AICreativeResponse;

export interface GenerateErrorResponse {
  error: {
    code: string;
    message: string;
  };
  issues?: Array<{
    path: string;
    message: string;
  }>;
  provider?: "smart-design" | "ai-creative";
  model?: string;
  fallbackAvailable?: {
    mode: "smart-design" | "manual-template";
    message: string;
  };
}
