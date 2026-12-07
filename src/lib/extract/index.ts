import type { ListingExtractionResult } from "@/types/listing";
import { parseListing } from "@/lib/extract/parse";
import {
  ListingRequestError,
  assertSafeListingTarget,
  validateListingUrls,
} from "@/lib/extract/safety";

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 12_000;
const MAX_REDIRECTS = 5;
const CONCURRENCY = 3;

const FETCH_HEADERS = {
  accept: "text/html,application/xhtml+xml",
  "user-agent": "GoFloatersStudio/0.1",
};

export async function extractListings(
  rawUrls: string[],
): Promise<ListingExtractionResult[]> {
  const urls = validateListingUrls(rawUrls);
  const results = new Array<ListingExtractionResult>(urls.length);
  let cursor = 0;

  async function worker() {
    while (cursor < urls.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await extractOne(urls[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, urls.length) }, () => worker()),
  );
  return results;
}

async function extractOne(url: URL): Promise<ListingExtractionResult> {
  try {
    const page = await fetchListingHtml(url);
    const listing = parseListing(page.html, page.finalUrl);
    const hasData = Boolean(
      listing.name ||
        listing.locality ||
        listing.city ||
        listing.price ||
        listing.openingHours ||
        listing.seats !== null ||
        listing.amenities.length ||
        listing.photos.length,
    );
    if (!hasData) {
      return {
        requestedUrl: url.href,
        ok: false,
        error: "No listing details found on the page.",
      };
    }
    return { requestedUrl: url.href, ok: true, listing };
  } catch (error) {
    const message =
      error instanceof ListingRequestError
        ? error.message
        : error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
          ? "The listing page timed out."
          : "Could not extract this listing.";
    return { requestedUrl: url.href, ok: false, error: message };
  }
}

async function fetchListingHtml(start: URL): Promise<{ html: string; finalUrl: string }> {
  let current = start;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertSafeListingTarget(current);
    const response = await fetch(current, {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: FETCH_HEADERS,
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location || hop === MAX_REDIRECTS) {
        throw new ListingRequestError("The listing URL redirected too many times.");
      }
      current = new URL(location, current);
      continue;
    }

    if (response.status === 401 || response.status === 403 || response.status === 429) {
      await response.body?.cancel();
      throw new ListingRequestError("The listing site refused access.");
    }
    if (response.status === 404) {
      await response.body?.cancel();
      throw new ListingRequestError("Listing page not found.");
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw new ListingRequestError(`Listing page returned status ${response.status}.`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(contentType)) {
      await response.body?.cancel();
      throw new ListingRequestError("Listing page was not HTML.");
    }

    return { html: await readLimited(response), finalUrl: current.href };
  }

  throw new ListingRequestError("The listing URL redirected too many times.");
}

async function readLimited(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) throw new ListingRequestError("Listing page was empty.");

  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        throw new ListingRequestError("Listing page is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (total === 0) throw new ListingRequestError("Listing page was empty.");
  return Buffer.concat(chunks).toString("utf8");
}

export { ListingRequestError };
