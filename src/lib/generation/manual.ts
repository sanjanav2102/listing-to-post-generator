import { brand } from "@/lib/brand";
import type { Listing } from "@/types/listing";
import type { PostDesign } from "@/types/generation";

const manualThemes = ["light", "dark", "golden"] as const;

export function createManualDesign(listing: Listing, index = 0): PostDesign {
  const location = [listing.locality, listing.city].filter(Boolean).join(", ");
  const headline = listing.name ?? (location || brand.name);
  const details = [listing.name, location].filter(Boolean);
  const localitySlug = listing.locality?.replace(/[^\p{L}\d]/gu, "").slice(0, 79);
  const localTag = localitySlug ? `#${localitySlug}` : null;

  return {
    listingId: listing.id,
    headline: headline.slice(0, 100),
    caption: details.join(" · ").slice(0, 500) || "Explore this workspace.",
    cta: "Explore this workspace",
    selectedPhotoIndex: listing.photos.length ? 0 : -1,
    layout: "photo-focused",
    theme: manualThemes[index % manualThemes.length],
    font: brand.fonts.primary,
    hashtags: ["#GoFloaters", ...(localTag ? [localTag] : [])],
  };
}
