import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { fetchRepresentativePhoto } from "@/lib/generation/images";
import { GenerationError } from "@/lib/generation/errors";
import { takeGenerationRequest } from "@/lib/generation/rate-limit";
import { normalizePhotoUrl } from "@/lib/extract/photos";
import { parseListingUrl } from "@/lib/extract/safety";

const MAX_BODY_BYTES = 180_000;
const photoListingSchema = z
  .object({
    id: z.string().min(1).max(100),
    sourceUrl: z.string().url().max(2048),
    photos: z.array(z.string().url().max(2048)).max(30),
  })
  .strict()
  .superRefine((listing, context) => {
    let sourceUrl: URL;
    try {
      sourceUrl = parseListingUrl(listing.sourceUrl);
    } catch (error) {
      context.addIssue({
        code: "custom",
        path: ["sourceUrl"],
        message: error instanceof Error ? error.message : "Invalid listing URL.",
      });
      return;
    }

    const slug = sourceUrl.pathname.replace(/\/+$/, "").split("/").at(-1);
    if (slug !== listing.id) {
      context.addIssue({
        code: "custom",
        path: ["id"],
        message: "Listing ID does not match the listing URL.",
      });
    }
    const seen = new Set<string>();
    listing.photos.forEach((photo, index) => {
      const normalized = normalizePhotoUrl(photo, listing.sourceUrl);
      if (!normalized) {
        context.addIssue({
          code: "custom",
          path: ["photos", index],
          message: "Photo URL is not an allowed GoFloaters image.",
        });
      } else if (seen.has(normalized)) {
        context.addIssue({
          code: "custom",
          path: ["photos", index],
          message: "Duplicate listing photo.",
        });
      } else {
        seen.add(normalized);
      }
    });
  });
const photoRequestSchema = z
  .object({
    listing: photoListingSchema,
    photoIndex: z.number().int().min(0).max(29),
  })
  .strict();

export async function POST(request: Request) {
  await connection();

  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return errorResponse("cross_origin_request", "Cross-origin requests are not accepted.", 403);
  }
  const address =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";
  if (!takeGenerationRequest(`image:${address}`)) {
    return errorResponse("rate_limited", "Too many image requests. Try again shortly.", 429);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return errorResponse("invalid_content_type", "Send a JSON request body.", 415);
  }

  let payload: unknown;
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_BODY_BYTES) {
    return errorResponse("request_too_large", "Image request body is too large.", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) {
    return errorResponse("invalid_json", "Request body must be valid JSON.", 400);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        return errorResponse("request_too_large", "Image request body is too large.", 413);
      }
      chunks.push(value);
    }
  } catch {
    return errorResponse("invalid_json", "Could not read the image request body.", 400);
  } finally {
    reader.releaseLock();
  }
  try {
    payload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return errorResponse("invalid_json", "Request body must be valid JSON.", 400);
  }

  const parsed = photoRequestSchema.safeParse(payload);
  if (!parsed.success) {
    return errorResponse("invalid_request", "Listing photo request is invalid.", 400);
  }

  try {
    const photo = await fetchRepresentativePhoto(
      parsed.data.listing,
      parsed.data.photoIndex,
    );
    if (!photo) {
      return errorResponse("photo_unavailable", "This listing has no photograph at that index.", 404);
    }
    return NextResponse.json(photo, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof GenerationError) {
      return errorResponse(error.code, error.message, error.status);
    }
    return errorResponse("image_fetch_failed", "Could not retrieve this listing photograph.", 502);
  }
}

function errorResponse(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}
