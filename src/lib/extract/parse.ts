import * as cheerio from "cheerio";
import type { Listing } from "@/types/listing";
import { cdnUrlsFromHtml, collectPhotos } from "@/lib/extract/photos";

const UNIT_LABELS: Record<string, string> = {
  DAY: "per day",
  HOUR: "per hour",
  WEEK: "per week",
  MONTH: "per month",
  YEAR: "per year",
};

export function parseListing(html: string, pageUrl: string): Listing {
  const $ = cheerio.load(html);
  const nodes = readJsonLd($);
  const business = nodes.find((node) => hasType(node, "LocalBusiness"));
  const product = nodes.find((node) => hasType(node, "Product"));
  const address = asRecord(business?.address);
  const offer = asRecord(product?.offers);
  const priceSpec = asRecord(offer?.priceSpecification);
  const brand = asRecord(product?.brand);
  const crumbs = namesFromBreadcrumbs(nodes, pageUrl);
  const rangePrice = priceFromRange(business?.priceRange);

  const locality =
    text(address?.addressLocality) ??
    localityFromBreadcrumbs(nodes) ??
    null;
  const city =
    cityFromBreadcrumbs(nodes) ?? cityFromSlug(pageUrl, locality) ?? null;

  const price =
    inr(offer?.price) ??
    inr(priceSpec?.price) ??
    rangePrice.price ??
    priceFromDom($).price;
  const priceType =
    rangePrice.priceType ??
    unitLabel(priceSpec?.unitText) ??
    unitLabel(priceSpec?.unitCode) ??
    priceFromDom($).priceType;
  const openingHours =
    openingHoursFromFaq(nodes) ??
    openingHoursFromSpecification(business?.openingHoursSpecification);
  const seats = seatsFromFaq(nodes);

  const name =
    composeName(crumbs.product, crumbs.operator) ??
    text(product?.name) ??
    text(business?.name) ??
    text(brand?.name) ??
    operatorFromDom($) ??
    text($("h1").first().text()) ??
    meta($, "og:title");

  const galleryPhotos = domImageUrls($, ".pg--grid, .imgSlider");
  const pagePhotos = galleryPhotos.length
    ? galleryPhotos
    : [...domImageUrls($), ...cdnUrlsFromHtml(html)];
  const photos = collectPhotos(
    [
      ...imageValues(business?.image),
      ...imageValues(product?.image),
      ...metaContents($, "og:image"),
      ...metaContents($, "twitter:image"),
      ...pagePhotos,
    ],
    pageUrl,
  );

  const pathname = new URL(pageUrl).pathname.replace(/\/+$/, "");
  const id = pathname.split("/").filter(Boolean).at(-1) ?? pathname;

  return {
    id,
    sourceUrl: pageUrl,
    name,
    locality,
    city,
    price,
    priceType,
    openingHours,
    seats,
    amenities: amenitiesFromDom($),
    photos,
  };
}

function openingHoursFromFaq(nodes: Record<string, unknown>[]): string | null {
  const answer = faqAnswer(
    nodes,
    /opening hours|hours.*(?:open|operation)|when.*open/i,
  );
  if (!answer) return null;
  return clean(
    answer
      .replace(/^.*?\b(?:opening|operating)\s+hours?\s+(?:are|is)\s+/i, "")
      .replace(/^.*?\bis open(?:ing)?\s+/i, "")
      .replace(/\.$/, ""),
  );
}

function openingHoursFromSpecification(value: unknown): string | null {
  const specifications = Array.isArray(value) ? value : [value];
  const entries = specifications.flatMap((item) => {
    const record = asRecord(item);
    const opens = text(record?.opens);
    const closes = text(record?.closes);
    if (!opens || !closes) return [];
    const dayValues = Array.isArray(record?.dayOfWeek)
      ? record.dayOfWeek
      : [record?.dayOfWeek];
    const days = dayValues
      .map((day) => text(day)?.split("/").at(-1)?.slice(0, 3))
      .filter((day): day is string => Boolean(day));
    if (!days.length) return [];
    return [`${days.join(", ")} ${opens}-${closes}`];
  });
  return entries.length ? clean(entries.join("; ")) : null;
}

function seatsFromFaq(nodes: Record<string, unknown>[]): number | null {
  const answer = faqAnswer(nodes, /how many seats?/i);
  const match = answer?.match(/\b(\d{1,3})\s+seats?\b/i);
  return match ? Number(match[1]) : null;
}

function faqAnswer(
  nodes: Record<string, unknown>[],
  questionPattern: RegExp,
): string | null {
  const faq = nodes.find((node) => hasType(node, "FAQPage"));
  const questions = Array.isArray(faq?.mainEntity) ? faq.mainEntity : [];
  for (const item of questions) {
    const question = asRecord(item);
    const answer = asRecord(question?.acceptedAnswer);
    if (!questionPattern.test(text(question?.name) ?? "")) continue;
    const value = text(answer?.text);
    if (value) return value;
  }
  return null;
}

function readJsonLd($: cheerio.CheerioAPI): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  $('script[type="application/ld+json"]').each((_, element) => {
    const raw = $(element).text().trim();
    if (!raw) return;
    try {
      nodes.push(...flattenLd(JSON.parse(raw)));
    } catch {
      // Ignore malformed structured data and keep later layers.
    }
  });
  return nodes;
}

function flattenLd(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(flattenLd);
  const record = asRecord(value);
  if (!record) return [];
  const graph = record["@graph"];
  if (Array.isArray(graph)) return graph.flatMap(flattenLd);
  return [record];
}

function hasType(node: Record<string, unknown> | undefined, type: string): boolean {
  if (!node) return false;
  const value = node["@type"];
  const types = Array.isArray(value) ? value : [value];
  return types.some((entry) => entry === type);
}

function namesFromBreadcrumbs(
  nodes: Record<string, unknown>[],
  pageUrl: string,
): { product: string | null; operator: string | null } {
  const crumbs = nodes.find((node) => hasType(node, "BreadcrumbList"));
  const list = Array.isArray(crumbs?.itemListElement)
    ? crumbs.itemListElement
    : [];
  const pagePath = new URL(pageUrl).pathname.replace(/\/+$/, "");
  let product: string | null = null;
  let productIndex = -1;

  list.forEach((item, index) => {
    const record = asRecord(item);
    const link = typeof record?.item === "string" ? record.item : "";
    const name = text(record?.name);
    if (!record || !link || !name) return;
    try {
      const path = new URL(link).pathname.replace(/\/+$/, "");
      if (path === pagePath) {
        product = name;
        productIndex = index;
      }
    } catch {
      // Skip crumb URLs that are not absolute.
    }
  });

  let operator: string | null = null;
  for (let index = productIndex - 1; index >= 0; index -= 1) {
    const record = asRecord(list[index]);
    const link = typeof record?.item === "string" ? record.item : "";
    const name = text(record?.name);
    if (!link || !name || name.toLowerCase() === "home") continue;
    try {
      if (/\/coworking-spaces\//i.test(new URL(link).pathname)) continue;
      operator = name;
      break;
    } catch {
      // Skip crumb URLs that are not absolute.
    }
  }

  return { product, operator };
}

function cityFromBreadcrumbs(nodes: Record<string, unknown>[]): string | null {
  const crumbs = nodes.find((node) => hasType(node, "BreadcrumbList"));
  const list = Array.isArray(crumbs?.itemListElement)
    ? crumbs.itemListElement
    : [];

  for (const item of list) {
    const record = asRecord(item);
    if (typeof record?.item !== "string") continue;
    try {
      const path = new URL(record.item).pathname.replace(/\/+$/, "");
      const match = path.match(/^\/coworking-spaces\/([a-z0-9-]+)$/i);
      if (match) return titleCaseSlug(match[1]);
    } catch {
      // Skip crumb URLs that are not absolute.
    }
  }

  return null;
}

function localityFromBreadcrumbs(nodes: Record<string, unknown>[]): string | null {
  const crumbs = nodes.find((node) => hasType(node, "BreadcrumbList"));
  const list = Array.isArray(crumbs?.itemListElement)
    ? crumbs.itemListElement
    : [];

  for (const item of list) {
    const record = asRecord(item);
    if (typeof record?.item !== "string") continue;
    try {
      const path = new URL(record.item).pathname.replace(/\/+$/, "");
      const match = path.match(/^\/coworking-spaces\/[a-z0-9-]+\/([a-z0-9-]+)$/i);
      if (match) return titleCaseSlug(match[1]);
    } catch {
      // Skip crumb URLs that are not absolute.
    }
  }

  return null;
}

function cityFromSlug(pageUrl: string, locality: string | null): string | null {
  if (!locality) return null;
  const slug = new URL(pageUrl).pathname.split("/").filter(Boolean).at(-1) ?? "";
  const localitySlug = locality
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const match = slug.match(new RegExp(`-${localitySlug}-([a-z0-9-]+)$`, "i"));
  return match ? titleCaseSlug(match[1]) : null;
}

function composeName(product: string | null, operator: string | null): string | null {
  if (product && operator && product.toLowerCase() !== operator.toLowerCase()) {
    return `${product} at ${operator}`;
  }
  return product ?? operator;
}

function amenitiesFromDom($: cheerio.CheerioAPI): string[] {
  const heading = $("h1, h2, h3, h4")
    .filter((_, element) => {
      const label = clean($(element).text()).toLowerCase().replace(/’/g, "'");
      return (
        label === "what this place offers" ||
        label === "what's included" ||
        label === "whats included" ||
        label === "amenities"
      );
    })
    .first();

  const scope = heading.length
    ? heading
        .parents()
        .filter((_, element) => $(element).find(".amenity-item").length > 0)
        .first()
    : $();
  const items = (scope.length ? scope : $("body")).find(".amenity-item");
  const amenities: string[] = [];
  const seen = new Set<string>();

  items.each((_, element) => {
    const label = clean($(element).find("p").first().text() || $(element).text());
    if (!label || isSchedule(label)) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    amenities.push(label);
  });

  return amenities.slice(0, 40);
}

function domImageUrls(
  $: cheerio.CheerioAPI,
  scope = "body",
): string[] {
  const urls: string[] = [];
  $(scope).find("img, source").each((_, element) => {
    for (const attribute of ["src", "data-src", "srcset"]) {
      const value = $(element).attr(attribute);
      if (!value) continue;
      if (attribute === "srcset") {
        for (const part of value.split(",")) {
          const candidate = part.trim().split(/\s+/)[0];
          if (candidate) urls.push(candidate);
        }
      } else {
        urls.push(value);
      }
    }
  });
  return urls;
}

function priceFromDom($: cheerio.CheerioAPI): {
  price: string | null;
  priceType: string | null;
} {
  const raw = clean(
    $(".discounted-price").first().text() || $(".price-container").first().text(),
  );
  const match = raw.match(/₹\s*[\d,]+(?:\.\d+)?/);
  const unit = clean($(".price-unit").first().text()).toLowerCase();
  return {
    price: match ? match[0].replace(/\s+/g, "") : null,
    priceType: unit.includes("hour")
      ? "per hour"
      : unit.includes("month")
        ? "per month"
        : unit.includes("week")
          ? "per week"
          : unit.includes("day")
            ? "per day"
            : null,
  };
}

function operatorFromDom($: cheerio.CheerioAPI): string | null {
  const match = clean($("body").text()).match(/operated by\s+([^.]{2,80})/i);
  return match ? clean(match[1]) : null;
}

function priceFromRange(value: unknown): {
  price: string | null;
  priceType: string | null;
} {
  const raw = text(value);
  if (!raw) return { price: null, priceType: null };
  const match = raw.match(
    /₹\s*([\d,]+(?:\.\d+)?)(?:\s*\/\s*(seat)\s*\/\s*(day|hour|week|month|year)|\s*\/\s*(day|hour|week|month|year))?/i,
  );
  if (!match) return { price: null, priceType: null };
  const amount = Number(match[1].replace(/,/g, ""));
  const unit = match[3] ?? match[4];
  return {
    price: Number.isFinite(amount) && amount > 0 ? `₹${match[1].replace(/,/g, "")}` : null,
    priceType: unit
      ? `${match[2] ? "per seat " : ""}${UNIT_LABELS[unit.toUpperCase()]}`
      : null,
  };
}

function imageValues(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(imageValues);
  const record = asRecord(value);
  if (typeof record?.url === "string") return [record.url];
  if (typeof record?.contentUrl === "string") return [record.contentUrl];
  return [];
}

function meta($: cheerio.CheerioAPI, property: string): string | null {
  return metaContents($, property)[0] ?? null;
}

function metaContents($: cheerio.CheerioAPI, property: string): string[] {
  const values: string[] = [];
  $(`meta[property="${property}"], meta[name="${property}"]`).each((_, element) => {
    const content = $(element).attr("content");
    if (content) values.push(content);
  });
  return values;
}

function inr(value: unknown): string | null {
  const amount =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^[\d,]+(\.\d+)?$/.test(value.trim())
        ? Number(value.replace(/,/g, ""))
        : null;
  if (amount === null || !Number.isFinite(amount) || amount <= 0) return null;
  return `₹${amount}`;
}

function unitLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const key = value.trim().toUpperCase().replace(/^HTTPS?:\/\/SCHEMA\.ORG\//, "");
  return UNIT_LABELS[key] ?? null;
}

function titleCaseSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function text(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return clean(value) || null;
}

function clean(value: string): string {
  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function isSchedule(value: string): boolean {
  return (
    /\b\d{1,2}:\d{2}\s*(am|pm)\b/i.test(value) ||
    /^closed\b/i.test(value)
  );
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}
