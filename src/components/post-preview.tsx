

import { forwardRef } from "react";
import { brand } from "@/lib/brand";
import { POSTER_FORMATS, type PosterFormatId } from "@/lib/generation/formats";
import type { Listing } from "@/types/listing";
import type { PostDesign } from "@/types/generation";

interface PostPreviewProps {
  listing: Listing;
  design: PostDesign;
  imageSource?: string;
  format?: PosterFormatId;
}

export const PostPreview = forwardRef<HTMLDivElement, PostPreviewProps>(
  function PostPreview(
    { listing, design, imageSource, format = "square" },
    ref,
  ) {
    const theme = brand.themes[design.theme];
    const dimensions = POSTER_FORMATS[format];
    const fullPhoto = design.layout === "photo-focused";
    const accentText =
      theme.accent.toLowerCase() === brand.colors.primary.toLowerCase()
        ? brand.colors.secondary
        : brand.colors.background;
    const headlineSize =
      design.headline.length > 72 ? 46 : design.headline.length > 46 ? 56 : 70;
    const captionSize =
      design.caption.length > 300
        ? 24
        : design.caption.length > 180
          ? 28
          : design.caption.length > 100
            ? 34
            : 40;
    const fontFamily =
      design.font === "Inter"
        ? "var(--font-inter), Inter, sans-serif"
        : "var(--font-dm-sans), DM Sans, sans-serif";
    const location = [listing.locality, listing.city].filter(Boolean).join(" · ");
    const amenities = listing.amenities.slice(0, 3);
    const openingHours = listing.openingHours
      ? formatOpeningHours(listing.openingHours)
      : null;

    return (
      <div
        ref={ref}
        data-post-renderer
        role="img"
        aria-label={`${design.headline} social post for ${listing.name ?? "GoFloaters workspace"}`}
        className="relative isolate overflow-hidden"
        style={{
          width: dimensions.width,
          height: dimensions.height,
          background: theme.background,
          color: theme.foreground,
          fontFamily,
        }}
      >
        {imageSource ? (
          <img
            src={imageSource}
            alt=""
            draggable={false}
            className="absolute left-0 top-0 w-full object-cover"
            style={{
              height: fullPhoto ? "100%" : "51%",
              objectPosition: "center",
            }}
          />
        ) : null}
        {fullPhoto ? (
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(16,24,45,.18) 8%, rgba(16,24,45,.18) 36%, rgba(16,24,45,.93) 100%)",
            }}
            aria-hidden="true"
          />
        ) : imageSource ? (
          <div
            className="absolute left-0 top-0 h-[51%] w-full"
            style={{
              background:
                "linear-gradient(180deg, rgba(16,24,45,.05) 50%, rgba(16,24,45,.58) 100%)",
            }}
            aria-hidden="true"
          />
        ) : (
          <div
            className="absolute left-0 top-0 h-[51%] w-full"
            style={{
              background: theme.id === "golden" ? "#F4BD49" : brand.colors.light,
            }}
            aria-hidden="true"
          />
        )}

        <div className="absolute left-[5.2%] top-[4.8%] flex h-[7%] items-center rounded-full bg-white px-5 shadow-sm">
          <img src={brand.logo.path} alt={brand.logo.alt} className="h-[66%] w-auto" />
        </div>
        {listing.price ? (
          <div
            className="absolute right-[5.2%] top-[5.1%] max-w-[43%] rounded-full px-6 py-3 text-center font-bold shadow-sm"
            style={{
              background: theme.accent,
              color: accentText,
              fontSize: 24,
              lineHeight: 1.2,
              overflowWrap: "anywhere",
            }}
          >
            {listing.price}
            {listing.priceType ? ` ${listing.priceType}` : ""}
          </div>
        ) : null}

        {design.layout === "bold" ? (
          <div
            className="absolute bottom-0 left-0 top-[51%] w-[1.4%]"
            style={{ background: theme.accent }}
            aria-hidden="true"
          />
        ) : null}

        <div
          className="absolute bottom-0 left-0 right-0 flex flex-col justify-end"
          style={{
            top: fullPhoto ? "45%" : "49%",
            padding: "0 5.2% 5%",
            color: fullPhoto ? "#FFFFFF" : theme.foreground,
          }}
        >
          <div className="space-y-3">
            {location ? (
              <p
                className="font-bold uppercase tracking-[0.16em]"
                style={{
                  fontSize: 22,
                  lineHeight: 1.25,
                  color: fullPhoto ? theme.accent : theme.muted,
                  overflowWrap: "anywhere",
                }}
              >
                {location}
              </p>
            ) : null}
            {listing.name ? (
              <p
                className="font-semibold"
                style={{
                  fontSize: 25,
                  lineHeight: 1.2,
                  color: fullPhoto ? "rgba(255,255,255,.82)" : theme.muted,
                  overflowWrap: "anywhere",
                }}
              >
                {listing.name}
              </p>
            ) : null}
            <h2
              className="font-extrabold tracking-tight"
              style={{
                color: fullPhoto ? "#FFFFFF" : theme.headline,
                fontSize: headlineSize,
                lineHeight: 1.04,
                overflowWrap: "anywhere",
              }}
            >
              {design.headline}
            </h2>
            <p
              className="font-medium"
              style={{
                color: fullPhoto ? "rgba(255,255,255,.94)" : theme.foreground,
                fontSize: captionSize,
                lineHeight: 1.25,
                whiteSpace: "pre-wrap",
                overflowWrap: "anywhere",
              }}
            >
              {design.caption}
            </p>
            {listing.seats !== null || openingHours ? (
              <div
                className="flex flex-wrap items-center gap-x-5 gap-y-1 font-semibold"
                style={{
                  color: fullPhoto ? "rgba(255,255,255,.86)" : theme.muted,
                  fontSize: 17,
                  lineHeight: 1.3,
                  overflowWrap: "anywhere",
                }}
              >
                {listing.seats !== null ? (
                  <span>{listing.seats} seats</span>
                ) : null}
                {openingHours ? <span>Hours: {openingHours}</span> : null}
              </div>
            ) : null}
            {amenities.length ? (
              <div className="flex flex-wrap gap-2">
                {amenities.map((amenity) => (
                  <span
                    key={amenity}
                    aria-label={amenity}
                    className="shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 font-semibold"
                    style={{
                      borderColor: fullPhoto ? "rgba(255,255,255,.45)" : `${theme.foreground}35`,
                      background: fullPhoto ? "rgba(255,255,255,.12)" : `${theme.background}CC`,
                      color: fullPhoto ? "#FFFFFF" : theme.foreground,
                      fontSize: 18,
                      lineHeight: 1.2,
                    }}
                  >
                    {amenity.length > 26 ? `${amenity.slice(0, 23)}…` : amenity}
                  </span>
                ))}
                {listing.amenities.length > amenities.length ? (
                  <span
                    className="shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold"
                    style={{
                      color: fullPhoto ? "#FFFFFF" : theme.muted,
                      background: fullPhoto ? "rgba(255,255,255,.12)" : `${theme.background}CC`,
                    }}
                  >
                    +{listing.amenities.length - amenities.length} more
                  </span>
                ) : null}
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-4 pt-1">
              <span
                className="inline-flex max-w-[78%] items-center justify-center rounded-full px-7 py-4 text-center font-bold"
                style={{
                  background: theme.accent,
                  color: accentText,
                  fontSize: 25,
                  lineHeight: 1.15,
                  overflowWrap: "anywhere",
                }}
              >
                {design.cta}
              </span>
              <span
                className="max-w-[35%] text-right font-semibold"
                style={{
                  color: fullPhoto ? "rgba(255,255,255,.78)" : theme.muted,
                  fontSize: 17,
                  lineHeight: 1.2,
                }}
              >
                {brand.name}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  },
);

PostPreview.displayName = "PostPreview";

function formatOpeningHours(value: string): string {
  return value
    .replace(/\s*:\s*/g, ":")
    .replace(/\s+to\s+/gi, "–")
    .replace(/\s*,\s*/g, " · ")
    .replace(/\s+/g, " ")
    .trim();
}
