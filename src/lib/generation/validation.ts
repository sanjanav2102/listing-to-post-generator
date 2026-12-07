import "server-only";

import { z } from "zod";
import {
  designFontIds,
  designLayoutIds,
  designThemeIds,
} from "@/lib/brand";
import { normalizePhotoUrl } from "@/lib/extract/photos";
import { listingKey, parseListingUrl } from "@/lib/extract/safety";

const priceTypeSchema = z
  .enum([
    "per day",
    "per hour",
    "per week",
    "per month",
    "per year",
    "per seat per day",
    "per seat per hour",
    "per seat per week",
    "per seat per month",
    "per seat per year",
  ])
  .nullable();

export const postDesignSchema = z
  .object({
    listingId: z.string().min(1).max(100),
    headline: z.string().min(1).max(100),
    caption: z.string().min(1).max(500),
    cta: z.string().min(1).max(80),
    selectedPhotoIndex: z.number().int().min(-1).max(29),
    layout: z.enum(designLayoutIds),
    theme: z.enum(designThemeIds),
    font: z.enum(designFontIds),
    hashtags: z.array(z.string().min(2).max(80)).max(12),
  })
  .strict();

export const designCarouselSchema = z
  .object({
    designs: z.array(postDesignSchema).min(1).max(4),
    channelCaptions: z
      .object({
        instagram: z.string().min(1).max(2200),
        linkedin: z.string().min(1).max(2200),
      })
      .strict(),
  })
  .strict();

export const listingInputSchema = z
  .object({
    id: z.string().min(1).max(100),
    sourceUrl: z.string().url().max(2048),
    name: z.string().max(180).nullable(),
    locality: z.string().max(180).nullable(),
    city: z.string().max(180).nullable(),
    price: z
      .string()
      .regex(/^₹(?:\d{1,3}(?:,\d{3})*|\d+)(?:\.\d+)?$/)
      .nullable(),
    priceType: priceTypeSchema,
    openingHours: z.string().max(500).nullable(),
    seats: z.number().int().min(0).max(999).nullable(),
    amenities: z.array(z.string().min(1).max(180)).max(40),
    photos: z.array(z.string().url().max(2048)).max(30),
  })
  .strict()
  .superRefine((listing, context) => {
    let url: URL;
    try {
      url = parseListingUrl(listing.sourceUrl);
    } catch (error) {
      context.addIssue({
        code: "custom",
        path: ["sourceUrl"],
        message: error instanceof Error ? error.message : "Invalid listing URL.",
      });
      return;
    }

    const slug = url.pathname.replace(/\/+$/, "").split("/").at(-1);
    if (slug !== listing.id) {
      context.addIssue({
        code: "custom",
        path: ["id"],
        message: "Listing ID does not match the listing URL.",
      });
    }

    const seenPhotos = new Set<string>();
    listing.photos.forEach((photo, index) => {
      const normalized = normalizePhotoUrl(photo, listing.sourceUrl);
      if (!normalized) {
        context.addIssue({
          code: "custom",
          path: ["photos", index],
          message: "Photo URL is not an allowed GoFloaters image.",
        });
      } else {
        if (seenPhotos.has(normalized)) {
          context.addIssue({
            code: "custom",
            path: ["photos", index],
            message: "Duplicate listing photo.",
          });
        }
        seenPhotos.add(normalized);
      }
    });
  });

const smartRequestSchema = z
  .object({
    mode: z.literal("smart-design"),
    listings: z.array(listingInputSchema).min(1).max(4),
    preferences: z.string().max(600).optional(),
  })
  .strict()
  .superRefine((request, context) => {
    const ids = new Set<string>();
    const urls = new Set<string>();
    request.listings.forEach((listing, index) => {
      const key = listingKey(new URL(listing.sourceUrl));
      if (ids.has(listing.id) || urls.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["listings", index],
          message: "Listings must be distinct.",
        });
      }
      ids.add(listing.id);
      urls.add(key);
    });
  });

const creativeRequestSchema = z
  .object({
    mode: z.literal("ai-creative"),
    listing: listingInputSchema,
    design: postDesignSchema,
    preferences: z.string().max(600).optional(),
  })
  .strict()
  .superRefine((request, context) => {
    if (request.design.listingId !== request.listing.id) {
      context.addIssue({
        code: "custom",
        path: ["design", "listingId"],
        message: "Design does not match the listing.",
      });
    }
    const photoIndex = request.design.selectedPhotoIndex;
    const photoCount = request.listing.photos.length;
    if (
      (photoCount === 0 && photoIndex !== -1) ||
      (photoCount > 0 && (photoIndex < 0 || photoIndex >= photoCount))
    ) {
      context.addIssue({
        code: "custom",
        path: ["design", "selectedPhotoIndex"],
        message: "Selected photo does not exist on this listing.",
      });
    }
  });

export const generateRequestSchema = z.discriminatedUnion("mode", [
  smartRequestSchema,
  creativeRequestSchema,
]);

export type GenerateRequest = z.infer<typeof generateRequestSchema>;
