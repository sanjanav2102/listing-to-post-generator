import "server-only";

import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import type { Listing } from "@/types/listing";
import type {
  AICreativeResponse,
  PostDesign,
  SmartDesignResponse,
} from "@/types/generation";
import { GenerationError, mapGeminiError } from "@/lib/generation/errors";
import {
  fetchRepresentativePhoto,
  type RepresentativePhoto,
} from "@/lib/generation/images";
import {
  MAX_CREATIVE_REFERENCE_BYTES,
  MAX_CREATIVE_REFERENCE_IMAGES,
} from "@/lib/generation/limits";
import {
  buildCreativePrompt,
  buildSmartDesignPrompt,
  SMART_DESIGN_INSTRUCTIONS,
} from "@/lib/generation/prompts";
import {
  designCarouselSchema,
  postDesignSchema,
} from "@/lib/generation/validation";

const IMAGE_OUTPUT_LIMIT = 6_000_000;
const smartDesignModelResponseSchema = z
  .object({
    designs: z
      .array(
        postDesignSchema
          .omit({ listingId: true })
          .extend({ listingIndex: z.number().int().min(0).max(3) })
          .strict(),
      )
      .min(1)
      .max(4),
    channelCaptions: designCarouselSchema.shape.channelCaptions,
  })
  .strict();

export async function createSmartDesign(
  apiKey: string,
  model: string,
  listings: Listing[],
  preferences?: string,
): Promise<SmartDesignResponse> {
  const photos = await fetchListingPhotos(listings);
  const parts: Array<
    | { text: string }
    | { inlineData: { data: string; mimeType: RepresentativePhoto["mimeType"] } }
  > = [{ text: buildSmartDesignPrompt(listings, photos, preferences) }];

  for (const listing of listings) {
    const photo = photos.get(listing.id);
    if (!photo) continue;
    parts.push(
      { text: `Original reference photograph for listing ${listing.id}.` },
      {
        inlineData: {
          data: photo.data,
          mimeType: photo.mimeType,
        },
      },
    );
  }

  const client = new GoogleGenAI({ apiKey });
  let response;
  try {
    response = await client.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        systemInstruction: SMART_DESIGN_INSTRUCTIONS,
        responseMimeType: "application/json",
        responseJsonSchema: geminiJsonSchema(smartDesignModelResponseSchema),
      },
    });
  } catch (error) {
    throw mapGeminiError(error);
  }

  if (!response.text) {
    throw new GenerationError(
      "Gemini returned no structured design response.",
      "invalid_model_output",
      502,
    );
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(response.text);
  } catch {
    throw new GenerationError(
      "Gemini returned invalid JSON. Try again or use the manual template.",
      "invalid_model_json",
      502,
    );
  }

  const parsed = smartDesignModelResponseSchema.safeParse(decoded);
  if (!parsed.success) {
    console.warn("[generation] Smart Design response failed Zod validation", {
      model,
      issuePaths: parsed.error.issues.map((issue) => issue.path.join(".")),
    });
    throw new GenerationError(
      "Gemini's design response did not match the approved design schema.",
      "invalid_model_output",
      502,
    );
  }

  if (parsed.data.designs.length !== listings.length) {
    console.warn("[generation] Smart Design returned the wrong design count", {
      model,
      submittedCount: listings.length,
      returnedCount: parsed.data.designs.length,
      submitted: listings.map((listing, listingIndex) => ({
        listingIndex,
        listingId: listing.id,
        selectedPhotoIndex: photos.get(listing.id)?.photoIndex ?? -1,
      })),
      returned: parsed.data.designs.map((design, designIndex) => ({
        designIndex,
        listingIndex: design.listingIndex,
        selectedPhotoIndex: design.selectedPhotoIndex,
      })),
    });
    throw new GenerationError(
      "Gemini did not return one design for every selected listing.",
      "design_count_mismatch",
      502,
    );
  }

  const designsByIndex = new Map<number, PostDesign>();
  const seenIndexes = new Set<number>();
  const validationFailures: Array<{
    designIndex: number;
    listingIndex: number;
    reasons: string[];
  }> = [];

  for (const [designIndex, generatedDesign] of parsed.data.designs.entries()) {
    const listingIndex = generatedDesign.listingIndex;
    const reasons: string[] = [];
    if (listingIndex >= listings.length) {
      reasons.push("unknown_listing_index");
    } else if (seenIndexes.has(listingIndex)) {
      reasons.push("duplicate_listing_index");
    }
    if (listingIndex < listings.length) {
      const listing = listings[listingIndex];
      const expectedPhotoIndex = photos.get(listing.id)?.photoIndex ?? -1;
      if (generatedDesign.selectedPhotoIndex !== expectedPhotoIndex) {
        reasons.push("photo_index_mismatch");
      }
    }
    if (reasons.length) {
      validationFailures.push({
        designIndex,
        listingIndex,
        reasons,
      });
    }
    if (listingIndex < listings.length) {
      seenIndexes.add(listingIndex);
      const mappedDesign = postDesignSchema.safeParse({
        listingId: listings[listingIndex].id,
        headline: generatedDesign.headline,
        caption: generatedDesign.caption,
        cta: generatedDesign.cta,
        selectedPhotoIndex: generatedDesign.selectedPhotoIndex,
        layout: generatedDesign.layout,
        theme: generatedDesign.theme,
        font: generatedDesign.font,
        hashtags: normalizeHashtags(generatedDesign.hashtags),
      });
      if (mappedDesign.success) {
        designsByIndex.set(listingIndex, mappedDesign.data);
      } else {
        validationFailures.push({
          designIndex,
          listingIndex,
          reasons: ["invalid_mapped_design"],
        });
      }
    }
  }

  const missingIndexes = listings
    .map((_, listingIndex) => listingIndex)
    .filter((listingIndex) => !seenIndexes.has(listingIndex));
  if (validationFailures.length || missingIndexes.length) {
    console.warn("[generation] Smart Design listing/photo mapping failed", {
      model,
      submitted: listings.map((listing, listingIndex) => ({
        listingIndex,
        listingId: listing.id,
        selectedPhotoIndex: photos.get(listing.id)?.photoIndex ?? -1,
      })),
      returned: parsed.data.designs.map((design, designIndex) => ({
        designIndex,
        listingIndex: design.listingIndex,
        selectedPhotoIndex: design.selectedPhotoIndex,
      })),
      failures: validationFailures,
      missingIndexes,
    });
    throw new GenerationError(
      `Gemini response failed listing/photo validation: ${validationFailures.flatMap((failure) => failure.reasons).join(", ") || "missing_listing_index"}.`,
      "design_mapping_invalid",
      502,
    );
  }

  const orderedDesigns: PostDesign[] = [];
  for (let listingIndex = 0; listingIndex < listings.length; listingIndex += 1) {
    const design = designsByIndex.get(listingIndex);
    if (!design) {
      throw new GenerationError(
        "Gemini did not return one design for every selected listing.",
        "invalid_model_output",
        502,
      );
    }
    orderedDesigns.push(design);
  }

  const carouselHashtags = Array.from(
    new Map(
      orderedDesigns
        .flatMap((design) => design.hashtags)
        .map((hashtag) => [hashtag.toLowerCase(), hashtag]),
    ).values(),
  );
  const captionHashtags = Array.from(
    new Map(
      ["#GoFloaters", "#FlexibleWorkspaces", ...carouselHashtags].map(
        (hashtag) => [hashtag.toLowerCase(), hashtag],
      ),
    ).values(),
  );
  const verifiedChannelCaptions = {
    instagram: includeHashtags(
      parsed.data.channelCaptions.instagram,
      captionHashtags.slice(0, 5),
    ),
    linkedin: includeHashtags(
      parsed.data.channelCaptions.linkedin,
      captionHashtags.slice(0, 3),
    ),
  };
  const validatedResponse = designCarouselSchema.safeParse({
    designs: orderedDesigns,
    channelCaptions: verifiedChannelCaptions,
  });
  if (!validatedResponse.success) {
    console.warn("[generation] Smart Design mapped response failed Zod validation", {
      model,
      issuePaths: validatedResponse.error.issues.map((issue) =>
        issue.path.join("."),
      ),
    });
    throw new GenerationError(
      "Gemini's design response did not match the approved design schema.",
      "invalid_model_output",
      502,
    );
  }

  console.info("[generation] Smart Design mapping validated", {
    model,
    mapping: validatedResponse.data.designs.map((design, listingIndex) => ({
      listingIndex,
      listingId: design.listingId,
      selectedPhotoIndex: design.selectedPhotoIndex,
    })),
  });

  return {
    provider: "smart-design",
    model,
    designs: validatedResponse.data.designs,
    channelCaptions: validatedResponse.data.channelCaptions,
  };
}

export async function createAICreative(
  apiKey: string,
  model: string,
  listing: Listing,
  design: PostDesign,
  preferences?: string,
): Promise<AICreativeResponse> {
  if (!listing.photos.length) {
    throw new GenerationError(
      "Nano Banana needs at least one selected listing photograph. Return to Page 2 and select a photo.",
      "reference_photo_required",
      422,
    );
  }
  if (listing.photos.length > MAX_CREATIVE_REFERENCE_IMAGES) {
    throw new GenerationError(
      `This studio allows up to ${MAX_CREATIVE_REFERENCE_IMAGES} selected photos per poster. This listing has ${listing.photos.length}; return to Page 2 and select fewer photos.`,
      "too_many_reference_photos",
      413,
    );
  }

  const photos = await fetchCreativePhotos(listing);
  const client = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  let interaction;
  try {
    interaction = await client.interactions.create({
      model,
      input: [
        {
          type: "text",
          text: buildCreativePrompt(listing, design, photos.length, preferences),
        },
        ...photos.map((photo) => ({
          type: "image" as const,
          data: photo.data,
          mime_type: photo.mimeType,
        })),
      ],
      response_format: {
        type: "image",
        mime_type: "image/jpeg",
        aspect_ratio: "1:1",
        image_size: "1K",
      },
    });
  } catch (error) {
    throw mapGeminiError(error);
  }

  const output = interaction.output_image;
  if (
    !output?.data ||
    !output.mime_type ||
    !["image/png", "image/jpeg", "image/webp"].includes(output.mime_type)
  ) {
    throw new GenerationError(
      "Nano Banana did not return a supported image.",
      "invalid_image_output",
      502,
    );
  }

  const bytes = Buffer.from(output.data, "base64");
  if (
    bytes.length === 0 ||
    bytes.length > IMAGE_OUTPUT_LIMIT ||
    !hasImageSignature(bytes, output.mime_type)
  ) {
    throw new GenerationError(
      "Nano Banana returned an invalid or oversized image.",
      "invalid_image_output",
      502,
    );
  }

  return {
    provider: "ai-creative",
    model,
    listingId: listing.id,
    design,
    image: {
      mimeType: output.mime_type,
      data: bytes.toString("base64"),
    },
  };
}

async function fetchCreativePhotos(listing: Listing): Promise<RepresentativePhoto[]> {
  const results: RepresentativePhoto[] = new Array(listing.photos.length);
  let cursor = 0;
  let failure: unknown;
  let totalBytes = 0;

  async function worker() {
    while (cursor < listing.photos.length && !failure) {
      const photoIndex = cursor;
      cursor += 1;
      try {
        const photo = await fetchRepresentativePhoto(listing, photoIndex);
        if (!photo) {
          throw new GenerationError(
            `Selected photo ${photoIndex + 1} is unavailable. Return to Page 2 and remove it or retry extraction.`,
            "reference_photo_unavailable",
            422,
          );
        }
        totalBytes += Buffer.byteLength(photo.data, "base64");
        if (totalBytes > MAX_CREATIVE_REFERENCE_BYTES) {
          throw new GenerationError(
            "The selected photos exceed Nano Banana's combined 4 MB image limit. Return to Page 2 and deselect some photos.",
            "reference_photos_too_large",
            413,
          );
        }
        results[photoIndex] = photo;
      } catch (error) {
        failure = error;
      }
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(2, listing.photos.length) },
      () => worker(),
    ),
  );
  if (failure) throw failure;
  return results;
}

async function fetchListingPhotos(
  listings: Listing[],
): Promise<Map<string, RepresentativePhoto>> {
  const results = new Map<string, RepresentativePhoto>();
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(2, listings.length) },
    async () => {
      while (cursor < listings.length) {
        const index = cursor;
        cursor += 1;
        const listing = listings[index];
        const photo = await fetchRepresentativePhoto(listing);
        if (photo) results.set(listing.id, photo);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

function normalizeHashtags(tags: string[]): string[] {
  const hashtags: string[] = [];
  const seen = new Set<string>();
  for (const tag of tags) {
    const body = tag.trim().replace(/^#+/u, "").replace(/[^\p{L}\d_]/gu, "");
    if (!body) continue;
    const hashtag = `#${body}`;
    const normalized = hashtag.toLowerCase();
    if (hashtag.length > 80 || seen.has(normalized)) continue;
    seen.add(normalized);
    hashtags.push(hashtag);
    if (hashtags.length === 12) break;
  }
  return hashtags;
}

function includeHashtags(caption: string, hashtags: string[]): string {
  const present = new Set(
    Array.from(caption.matchAll(/#[\p{L}\d_]+/gu), (match) =>
      match[0].toLowerCase(),
    ),
  );
  const missing = hashtags.filter(
    (hashtag) => !present.has(hashtag.toLowerCase()),
  );
  if (!missing.length) return caption;

  const suffix = missing.join(" ");
  const content = caption.trim();
  const availableLength = Math.max(0, 2200 - suffix.length - 2);
  return `${content.slice(0, availableLength).trimEnd()}\n\n${suffix}`;
}

function geminiJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const jsonSchema = z.toJSONSchema(schema) as Record<string, unknown>;
  delete jsonSchema.$schema;
  return jsonSchema;
}

function hasImageSignature(bytes: Buffer, mimeType: string): boolean {
  if (mimeType === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
    );
  }
  return (
    mimeType === "image/webp" &&
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  );
}

