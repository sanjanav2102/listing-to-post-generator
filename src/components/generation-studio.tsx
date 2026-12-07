"use client";

import { useRef, useState } from "react";
import { brand } from "@/lib/brand";
import { createManualDesign } from "@/lib/generation/manual";
import type { Listing } from "@/types/listing";
import type {
  AICreativeResponse,
  GenerateErrorResponse,
  GenerateResponse,
  PostDesign,
  SmartDesignResponse,
} from "@/types/generation";
import { PostPreview } from "@/components/post-preview";

interface GenerationStudioProps {
  listings: Listing[];
}

type CreativeImage = AICreativeResponse["image"];

export function GenerationStudio({ listings }: GenerationStudioProps) {
  const [designs, setDesigns] = useState<PostDesign[]>([]);
  const editedFieldsRef = useRef<Record<string, Partial<PostDesign>>>({});
  const editedChannelCaptionsRef = useRef<
    Partial<SmartDesignResponse["channelCaptions"]>
  >({});
  const [preferences, setPreferences] = useState("");
  const [channelCaptions, setChannelCaptions] =
    useState<SmartDesignResponse["channelCaptions"] | null>(null);
  const [smartLoading, setSmartLoading] = useState(false);
  const [smartError, setSmartError] = useState<string | null>(null);
  const [fallbackMode, setFallbackMode] = useState<
    "smart-design" | "manual-template" | null
  >(null);
  const [manualTemplate, setManualTemplate] = useState(false);
  const [creativeImages, setCreativeImages] = useState<
    Record<string, CreativeImage>
  >({});
  const [creativeLoading, setCreativeLoading] = useState<string | null>(null);
  const [creativeErrors, setCreativeErrors] = useState<Record<string, string>>(
    {},
  );

  async function generateSmartDesign() {
    if (listings.length < 3 || listings.length > 4) {
      setSmartError("Smart Design needs 3 or 4 successfully extracted listings.");
      return;
    }

    setSmartLoading(true);
    setSmartError(null);
    setFallbackMode(null);
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "smart-design",
          listings,
          preferences: preferences.trim() || undefined,
        }),
      });
      const body = (await response.json()) as
        | GenerateResponse
        | GenerateErrorResponse;
      if (!response.ok || "error" in body || !("designs" in body)) {
        const failure = body as GenerateErrorResponse;
        setSmartError(
          "error" in failure
            ? failure.error.message
            : "Smart Design returned an unexpected response.",
        );
        setFallbackMode(failure.fallbackAvailable?.mode ?? "manual-template");
        return;
      }

      const generated = body as SmartDesignResponse;
      setDesigns(
        generated.designs.map((design) => ({
          ...design,
          ...editedFieldsRef.current[design.listingId],
        })),
      );
      setChannelCaptions({
        ...generated.channelCaptions,
        ...editedChannelCaptionsRef.current,
      });
      setManualTemplate(false);
    } catch {
      setSmartError("Could not reach the generation API.");
      setFallbackMode("manual-template");
    } finally {
      setSmartLoading(false);
    }
  }

  function useManualTemplate() {
    setDesigns(
      listings.map((listing, index) => ({
        ...createManualDesign(listing, index),
        ...editedFieldsRef.current[listing.id],
      })),
    );
    setChannelCaptions(null);
    setManualTemplate(true);
    setSmartError(null);
    setFallbackMode(null);
  }

  async function generateCreative(listing: Listing, design: PostDesign) {
    setCreativeLoading(listing.id);
    setCreativeErrors((current) => ({ ...current, [listing.id]: "" }));
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "ai-creative", listing, design }),
      });
      const body = (await response.json()) as
        | GenerateResponse
        | GenerateErrorResponse;
      if (!response.ok || "error" in body || !("image" in body)) {
        const failure = body as GenerateErrorResponse;
        setCreativeErrors((current) => ({
          ...current,
          [listing.id]:
            "error" in failure
              ? failure.error.message
              : "AI Creative returned an unexpected response.",
        }));
        setFallbackMode(failure.fallbackAvailable?.mode ?? "smart-design");
        return;
      }
      const generated = body as AICreativeResponse;
      setCreativeImages((current) => ({
        ...current,
        [listing.id]: generated.image,
      }));
    } catch {
      setCreativeErrors((current) => ({
        ...current,
        [listing.id]: "Could not reach the generation API.",
      }));
    } finally {
      setCreativeLoading(null);
    }
  }

  function updateDesign<K extends keyof PostDesign>(
    listingId: string,
    field: K,
    value: PostDesign[K],
  ) {
    editedFieldsRef.current = {
      ...editedFieldsRef.current,
      [listingId]: {
        ...editedFieldsRef.current[listingId],
        [field]: value,
      },
    };
    setDesigns((current) =>
      current.map((design) =>
        design.listingId === listingId ? { ...design, [field]: value } : design,
      ),
    );
  }

  const listingsById = new Map(listings.map((listing) => [listing.id, listing]));
  const designsWithListings = designs.flatMap((design) => {
    const listing = listingsById.get(design.listingId);
    return listing ? [{ design, listing }] : [];
  });

  return (
    <section className="space-y-5 rounded-2xl border border-black/10 bg-white/70 p-5">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold" style={{ color: brand.colors.secondary }}>
          Generate social posts
        </h2>
        <p className="text-sm" style={{ color: brand.colors.muted }}>
          Smart Design makes one editable slide per listing in a single Gemini
          request. Paid image generation is opt-in and disabled by default.
        </p>
      </div>

      <label className="block space-y-1 text-sm font-medium">
        Optional style preferences
        <textarea
          value={preferences}
          maxLength={600}
          rows={2}
          onChange={(event) => setPreferences(event.target.value)}
          placeholder="For example: highlight the neighborhood and keep the tone calm."
          className="w-full rounded-lg border bg-white px-3 py-2 font-normal"
        />
      </label>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={generateSmartDesign}
          disabled={smartLoading || listings.length < 3 || listings.length > 4}
          className="rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
          style={{ background: brand.colors.primary, color: brand.colors.secondary }}
        >
          {smartLoading ? "Generating with Gemini…" : "Generate Smart Design"}
        </button>
        <button
          type="button"
          onClick={useManualTemplate}
          className="rounded-full border px-5 py-2.5 text-sm font-semibold"
        >
          Use manual template
        </button>
      </div>

      {listings.length < 3 ? (
        <p className="text-sm text-gray-600">
          Extract at least three successful listings to generate a carousel.
        </p>
      ) : null}
      {smartError ? (
        <div className="space-y-2" role="alert">
          <p className="text-sm text-red-800">{smartError}</p>
          {fallbackMode === "manual-template" ? (
            <button type="button" className="text-sm font-semibold underline" onClick={useManualTemplate}>
              Use a manual template (not AI-generated)
            </button>
          ) : null}
        </div>
      ) : null}

      {fallbackMode === "smart-design" ? (
        <button
          type="button"
          className="text-sm font-semibold underline"
          onClick={generateSmartDesign}
          disabled={smartLoading || listings.length < 3}
        >
          Continue with Smart Design
        </button>
      ) : null}

      {manualTemplate ? (
        <p className="text-sm font-semibold" style={{ color: brand.colors.muted }}>
          Manual template · not AI-generated
        </p>
      ) : designs.length ? (
        <p className="text-sm font-semibold" style={{ color: brand.colors.muted }}>
          Smart Design · Gemini
        </p>
      ) : null}

      {designsWithListings.length ? (
        <div className="space-y-5">
          {designsWithListings.map(({ design, listing }) => (
            <div key={listing.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-semibold">{listing.name ?? "Workspace"}</h3>
                <button
                  type="button"
                  onClick={() => generateCreative(listing, design)}
                  disabled={creativeLoading !== null}
                  className="rounded-full border px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {creativeLoading === listing.id
                    ? "Generating paid image…"
                    : creativeImages[listing.id]
                      ? "Retry AI Creative (paid)"
                      : "Generate AI Creative image (paid)"}
                </button>
              </div>
              {creativeErrors[listing.id] ? (
                <p className="text-sm text-red-800" role="alert">
                  {creativeErrors[listing.id]}
                </p>
              ) : null}
              <PostPreview
                listing={listing}
                design={design}
                generatedImage={creativeImages[listing.id]}
                onChange={(field, value) =>
                  updateDesign(listing.id, field, value)
                }
              />
            </div>
          ))}
        </div>
      ) : null}

      {channelCaptions ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">
            Instagram caption
            <textarea
              value={channelCaptions.instagram}
              rows={4}
              onChange={(event) => {
                const instagram = event.target.value;
                editedChannelCaptionsRef.current = {
                  ...editedChannelCaptionsRef.current,
                  instagram,
                };
                setChannelCaptions({ ...channelCaptions, instagram });
              }}
              className="w-full rounded-lg border bg-white px-3 py-2 font-normal"
            />
          </label>
          <label className="space-y-1 text-sm font-medium">
            LinkedIn caption
            <textarea
              value={channelCaptions.linkedin}
              rows={4}
              onChange={(event) => {
                const linkedin = event.target.value;
                editedChannelCaptionsRef.current = {
                  ...editedChannelCaptionsRef.current,
                  linkedin,
                };
                setChannelCaptions({ ...channelCaptions, linkedin });
              }}
              className="w-full rounded-lg border bg-white px-3 py-2 font-normal"
            />
          </label>
        </div>
      ) : null}
    </section>
  );
}
