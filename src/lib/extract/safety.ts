import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const ALLOWED_HOSTS = new Set(["gofloaters.com", "www.gofloaters.com"]);
const LISTING_PATHS = [
  /^\/coworking-space\/gooffice-\d+-[a-z0-9-]+\/?$/i,
  /^\/meeting-space\/gospace-\d+-[a-z0-9-]+\/?$/i,
  /^\/office-space\/gooffice-\d+-[a-z0-9-]+\/?$/i,
];

export class ListingRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ListingRequestError";
  }
}

export function listingKey(url: URL): string {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "").toLowerCase();
  return `${host}${path}`;
}

export function validateListingUrls(rawUrls: string[]): URL[] {
  if (rawUrls.length < 3 || rawUrls.length > 4) {
    throw new ListingRequestError("Provide 3 or 4 listing URLs.");
  }

  const urls: URL[] = [];
  const seen = new Set<string>();

  for (const raw of rawUrls) {
    const url = parseListingUrl(raw);
    const key = listingKey(url);
    if (seen.has(key)) {
      throw new ListingRequestError(`Duplicate listing URL: ${raw.trim()}`);
    }
    seen.add(key);
    urls.push(url);
  }

  return urls;
}

export function parseListingUrl(raw: string): URL {
  const value = raw.trim();
  if (!value) {
    throw new ListingRequestError("A listing URL is empty.");
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ListingRequestError(`Malformed URL: ${value}`);
  }

  assertListingShape(url);
  return url;
}

export async function assertSafeListingTarget(url: URL): Promise<void> {
  assertListingShape(url);
  await assertPublicDns(url.hostname);
}

function assertListingShape(url: URL): void {
  if (url.username || url.password) {
    throw new ListingRequestError("Listing URLs cannot include credentials.");
  }
  if (url.protocol !== "https:") {
    throw new ListingRequestError("Listing URLs must use https.");
  }
  if (url.port && url.port !== "443") {
    throw new ListingRequestError("Listing URLs must use the default https port.");
  }
  if (url.search || url.hash) {
    throw new ListingRequestError(
      "Listing URLs must not include a query string or hash.",
    );
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (isIP(host)) {
    throw new ListingRequestError("Listing URLs must use the GoFloaters domain.");
  }
  if (!ALLOWED_HOSTS.has(host)) {
    throw new ListingRequestError(
      "Extraction is limited to individual listings on gofloaters.com.",
    );
  }
  if (url.pathname === "/" || url.pathname === "") {
    throw new ListingRequestError("Homepage URLs are not listings.");
  }
  if (!LISTING_PATHS.some((path) => path.test(url.pathname))) {
    throw new ListingRequestError(
      "Only individual GoFloaters coworking, meeting-space, or office-space listing URLs are accepted.",
    );
  }
}

export async function assertPublicDns(hostname: string): Promise<void> {
  let records: { address: string }[];
  try {
    records = await lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new ListingRequestError("Could not resolve the listing host.");
  }

  if (records.length === 0) {
    throw new ListingRequestError("Could not resolve the listing host.");
  }

  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new ListingRequestError("Refused to fetch a private or local address.");
    }
  }
}

function isPrivateAddress(address: string): boolean {
  const ipVersion = isIP(address);
  if (ipVersion === 0) return true;

  if (ipVersion === 6) {
    const value = address.toLowerCase();
    if (value === "::1" || value === "::") return true;
    if (value.startsWith("fc") || value.startsWith("fd")) return true;
    if (value.startsWith("fe80") || value.startsWith("ff")) return true;
    const mapped = value.match(/:ffff:(\d+\.\d+\.\d+\.\d+)$/);
    return mapped ? isPrivateAddress(mapped[1]) : false;
  }

  const parts = address.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return true;
  }

  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}
