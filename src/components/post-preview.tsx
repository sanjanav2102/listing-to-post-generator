"use client";

import { brand, designFontIds, designLayoutIds, designThemeIds } from "@/lib/brand";
import type { Listing } from "@/types/listing";
import type { PostDesign } from "@/types/generation";

interface PostPreviewProps {
  listing: Listing;
  design: PostDesign;
  generatedImage?: { data: string; mimeType: string };
  onChange: <K extends keyof PostDesign>(field: K, value: PostDesign[K]) => void;
}

export function PostPreview({
  listing,
  design,
  generatedImage,
  onChange,
}: PostPreviewProps) {
  const theme = brand.themes[design.theme];
  const originalPhoto = listing.photos[design.selectedPhotoIndex];
  const image = generatedImage
    ? `data:${generatedImage.mimeType};base64,${generatedImage.data}`
    : originalPhoto;
  const fontFamily =
    design.font === "Inter"
      ? "var(--font-inter), Inter, sans-serif"
      : "var(--font-dm-sans), DM Sans, sans-serif";

  return (
    <article className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
      <div
        className="relative isolate overflow-hidden rounded-xl"
        style={{
          aspectRatio: "1 / 1",
          background: theme.background,
          color: theme.foreground,
          fontFamily,
        }}
        aria-label={`${design.layout} post preview for ${listing.name ?? "workspace"}`}
      >
        {image ? (
          <img
            src={image}
            alt={listing.name ?? "Workspace"}
            className="absolute inset-0 -z-10 h-full w-full object-cover"
          />
        ) : null}
        <div
          className="absolute inset-0 -z-10"
          style={{
            background:
              design.layout === "minimal"
                ? "linear-gradient(180deg, transparent 30%, rgba(0,0,0,.76) 100%)"
                : design.layout === "bold"
                  ? "linear-gradient(135deg, rgba(0,0,0,.12), rgba(0,0,0,.78))"
                  : "linear-gradient(180deg, transparent 42%, rgba(0,0,0,.7) 100%)",
          }}
        />
        <div className="flex h-full flex-col justify-between p-5 text-white">
          <div className="flex items-start justify-between gap-2">
            <img
              src={brand.logo.path}
              alt={brand.logo.alt}
              className="h-8 w-auto rounded bg-white/90 p-1"
            />
            {listing.price ? (
              <span
                className="rounded-full px-3 py-1 text-xs font-bold"
                style={{ background: theme.accent, color: theme.headline }}
              >
                {listing.price}
                {listing.priceType ? ` ${listing.priceType}` : ""}
              </span>
            ) : null}
          </div>

          <div
            className="space-y-2"
            style={
              design.layout === "bold"
                ? {
                    borderLeft: `5px solid ${theme.accent}`,
                    paddingLeft: 12,
                  }
                : undefined
            }
          >
            <p className="text-xs font-semibold uppercase tracking-widest">
              {[listing.locality, listing.city].filter(Boolean).join(" · ")}
            </p>
            <h3 className="text-2xl leading-tight font-bold">{design.headline}</h3>
            <p className="line-clamp-3 text-sm">{design.caption}</p>
            <span
              className="inline-flex rounded-full px-4 py-2 text-xs font-bold"
              style={{ background: theme.accent, color: theme.headline }}
            >
              {design.cta}
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          Headline
          <input
            value={design.headline}
            maxLength={100}
            onChange={(event) => onChange("headline", event.target.value)}
            className="w-full rounded-lg border px-3 py-2 font-normal"
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          CTA
          <input
            value={design.cta}
            maxLength={80}
            onChange={(event) => onChange("cta", event.target.value)}
            className="w-full rounded-lg border px-3 py-2 font-normal"
          />
        </label>
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Caption
          <textarea
            value={design.caption}
            maxLength={500}
            rows={3}
            onChange={(event) => onChange("caption", event.target.value)}
            className="w-full rounded-lg border px-3 py-2 font-normal"
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Layout
          <select
            value={design.layout}
            onChange={(event) =>
              onChange("layout", event.target.value as PostDesign["layout"])
            }
            className="w-full rounded-lg border px-3 py-2 font-normal"
          >
            {designLayoutIds.map((layout) => (
              <option key={layout} value={layout}>
                {layout}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Theme
          <select
            value={design.theme}
            onChange={(event) =>
              onChange("theme", event.target.value as PostDesign["theme"])
            }
            className="w-full rounded-lg border px-3 py-2 font-normal"
          >
            {designThemeIds.map((themeId) => (
              <option key={themeId} value={themeId}>
                {brand.themes[themeId].label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Font
          <select
            value={design.font}
            onChange={(event) =>
              onChange("font", event.target.value as PostDesign["font"])
            }
            className="w-full rounded-lg border px-3 py-2 font-normal"
          >
            {designFontIds.map((font) => (
              <option key={font} value={font}>
                {font}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-gray-500">
        {design.hashtags.join(" ")}
      </p>
    </article>
  );
}
