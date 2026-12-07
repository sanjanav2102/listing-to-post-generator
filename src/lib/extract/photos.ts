const PHOTO_HOSTS = new Set([
  "cdn.app.gofloaters.com",
  "gofloaters.com",
  "www.gofloaters.com",
]);

const BLOCKED_HOSTS = new Set([
  "assets.gofloaters.com",
  "www.assets.gofloaters.com",
]);

const BLOCKED_NAME =
  /logo|icon|favicon|sprite|badge|reward|avatar|placeholder|hubble|newui|clients|emoji/i;

const PHOTO_EXTENSION = /\.(jpe?g|png|webp|avif)$/i;

const MAX_PHOTOS = 30;

export function collectPhotos(candidates: string[], pageUrl: string): string[] {
  const seen = new Set<string>();
  const photos: string[] = [];

  for (const candidate of candidates) {
    const normalized = normalizePhotoUrl(candidate, pageUrl);
    if (!normalized) continue;
    const key = photoKey(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    photos.push(normalized);
    if (photos.length >= MAX_PHOTOS) break;
  }

  return photos;
}

export function cdnUrlsFromHtml(html: string): string[] {
  const matches =
    html.match(/https?:\/\/cdn\.app\.gofloaters\.com\/[^"'\\\s<>]+/g) ?? [];
  return matches.map((value) =>
    value.replace(/&amp;/g, "&").replace(/[),.;]+$/g, ""),
  );
}

export function normalizePhotoUrl(
  raw: string,
  pageUrl: string,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /^(data|blob|javascript):/i.test(trimmed)) return null;

  let url: URL;
  try {
    url = new URL(trimmed, pageUrl);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username || url.password) return null;

  const host = url.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host) || !PHOTO_HOSTS.has(host)) return null;

  let path = url.pathname;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }

  if (path.endsWith(".svg") || BLOCKED_NAME.test(path)) return null;
  if (host !== "cdn.app.gofloaters.com" && !PHOTO_EXTENSION.test(path)) {
    return null;
  }

  url.hash = "";
  return url.href;
}

function photoKey(value: string): string {
  const url = new URL(value);
  let path = url.pathname;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    path = url.pathname;
  }
  return `${url.origin}${path}`;
}
