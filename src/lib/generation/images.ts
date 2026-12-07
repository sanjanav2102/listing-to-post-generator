import "server-only";

import { assertPublicDns } from "@/lib/extract/safety";
import { normalizePhotoUrl } from "@/lib/extract/photos";
import type { Listing } from "@/types/listing";
import { GenerationError } from "@/lib/generation/errors";

const MAX_IMAGE_BYTES = 750_000;
const MAX_REDIRECTS = 3;
const IMAGE_TIMEOUT_MS = 8_000;
const ACCEPTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface RepresentativePhoto {
  data: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  photoIndex: number;
}

export async function fetchRepresentativePhoto(
  listing: Pick<Listing, "id" | "sourceUrl" | "photos">,
  photoIndex = 0,
): Promise<RepresentativePhoto | null> {
  if (!listing.photos.length) return null;
  if (
    !Number.isInteger(photoIndex) ||
    photoIndex < 0 ||
    photoIndex >= listing.photos.length
  ) {
    throw new GenerationError(
      "The selected reference photo does not exist.",
      "invalid_image_url",
      400,
    );
  }

  const start = normalizePhotoUrl(
    listing.photos[photoIndex],
    listing.sourceUrl,
  );
  if (!start) {
    throw new GenerationError(
      "The representative photo URL is not allowed.",
      "invalid_image_url",
      400,
    );
  }

  let current = new URL(start);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertSafeImageTarget(current);

    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS),
        headers: { accept: "image/jpeg,image/png,image/webp" },
      });
    } catch (error) {
      throw new GenerationError(
        error instanceof Error && error.name === "TimeoutError"
          ? "The representative photo request timed out."
          : "Could not retrieve the representative photo.",
        "image_fetch_failed",
        502,
      );
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === MAX_REDIRECTS) {
        throw new GenerationError(
          "The representative photo redirected too many times.",
          "unsafe_image_redirect",
          400,
        );
      }
      const redirected = normalizePhotoUrl(location, current.href);
      if (!redirected) {
        throw new GenerationError(
          "The representative photo redirected to an unsafe URL.",
          "unsafe_image_redirect",
          400,
        );
      }
      current = new URL(redirected);
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();
      throw new GenerationError(
        "The representative photo could not be retrieved.",
        "image_fetch_failed",
        502,
      );
    }

    const contentType = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!ACCEPTED_IMAGE_TYPES.has(contentType)) {
      await response.body?.cancel();
      throw new GenerationError(
        "The representative photo has an unsupported image type.",
        "invalid_image_mime",
        415,
      );
    }

    const bytes = await readImageLimited(response);
    const detectedType = detectImageType(bytes);
    if (detectedType !== contentType) {
      throw new GenerationError(
        "The representative photo type did not match its content.",
        "invalid_image_mime",
        415,
      );
    }

    return {
      data: bytes.toString("base64"),
      mimeType: detectedType,
      photoIndex,
    };
  }

  throw new GenerationError(
    "The representative photo redirected too many times.",
    "unsafe_image_redirect",
    400,
  );
}

async function assertSafeImageTarget(url: URL): Promise<void> {
  if (!normalizePhotoUrl(url.href, url.href)) {
    throw new GenerationError(
      "The image URL is not an allowed GoFloaters photo.",
      "invalid_image_url",
      400,
    );
  }
  try {
    await assertPublicDns(url.hostname);
  } catch {
    throw new GenerationError(
      "The image host did not resolve to a public address.",
      "unsafe_image_host",
      400,
    );
  }
}

async function readImageLimited(response: Response): Promise<Buffer> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new GenerationError(
      "The representative photo response was empty.",
      "invalid_image",
      415,
    );
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new GenerationError(
          "The representative photo exceeds the size limit.",
          "image_too_large",
          413,
        );
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof GenerationError) throw error;
    throw new GenerationError(
      "Could not read the representative photo.",
      "image_fetch_failed",
      502,
    );
  } finally {
    reader.releaseLock();
  }

  if (!total) {
    throw new GenerationError(
      "The representative photo response was empty.",
      "invalid_image",
      415,
    );
  }
  return Buffer.concat(chunks);
}

function detectImageType(bytes: Buffer): RepresentativePhoto["mimeType"] | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    )
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
