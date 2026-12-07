"use client";

import { useState } from "react";
import { brand, designThemes } from "@/lib/brand";
import { GenerationStudio } from "@/components/generation-studio";
import type { ExtractResponse, ListingExtractionResult } from "@/types/listing";

const SAMPLE_URLS = [
  "https://gofloaters.com/coworking-space/gooffice-1418-open-desks-anna-nagar-chennai/",
  "https://gofloaters.com/coworking-space/gooffice-1727-open-desks-guindy-chennai/",
  "https://gofloaters.com/coworking-space/gooffice-1658-open-desks-perungudi-chennai/",
  "https://gofloaters.com/coworking-space/gooffice-1484-5-seater-private-cabin-nungambakkam-chennai/",
];

export function ExtractForm() {
  const [urls, setUrls] = useState(SAMPLE_URLS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ListingExtractionResult[] | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filled = urls.map((url) => url.trim()).filter(Boolean);
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ urls: filled }),
      });
      const body = (await response.json()) as ExtractResponse & { error?: string };
      if (!response.ok) {
        setResults(null);
        setError(body.error ?? "Extraction failed.");
        return;
      }
      setResults(body.results);
    } catch {
      setResults(null);
      setError("Could not reach the extraction API.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <h1
          className="text-3xl font-semibold tracking-tight"
          style={{ color: brand.colors.secondary, fontFamily: "var(--font-dm-sans), DM Sans, sans-serif" }}
        >
          Listing extraction
        </h1>
        <p style={{ color: brand.colors.muted }}>
          Paste 3 or 4 GoFloaters listing URLs. Studio reads the live pages and
          returns the workspace details it can verify.
        </p>
        <div className="flex flex-wrap gap-2" aria-label="Design presets">
          {designThemes.map((theme) => (
            <span
              key={theme.id}
              className="rounded-full px-3 py-1 text-xs font-medium"
              style={{
                background: theme.background,
                color: theme.headline,
                border: `1px solid ${theme.accent}`,
              }}
            >
              {theme.label}
            </span>
          ))}
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="space-y-4 rounded-2xl p-5"
        style={{ background: brand.colors.background }}
      >
        {urls.map((url, index) => (
          <label key={index} className="block space-y-1 text-sm font-medium">
            Listing {index + 1}
            <input
              value={url}
              onChange={(event) => {
                const next = [...urls];
                next[index] = event.target.value;
                setUrls(next);
              }}
              inputMode="url"
              placeholder="https://gofloaters.com/coworking-space/..."
              className="mt-1 w-full rounded-lg border px-3 py-2 text-sm font-normal outline-none"
              style={{ borderColor: "#DEE2E6", color: brand.colors.text }}
            />
          </label>
        ))}
        <button
          type="submit"
          disabled={loading}
          className="rounded-full px-5 py-2.5 text-sm font-semibold disabled:opacity-60"
          style={{ background: brand.colors.primary, color: brand.colors.secondary }}
        >
          {loading ? "Extracting…" : "Extract listings"}
        </button>
        {error ? (
          <p className="text-sm" role="alert" style={{ color: "#9B1C1C" }}>
            {error}
          </p>
        ) : null}
      </form>

      {results ? (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold" style={{ color: brand.colors.secondary }}>
            Results
          </h2>
          {results.map((result) =>
            result.ok ? (
              <article
                key={result.requestedUrl}
                className="space-y-4 rounded-2xl p-5"
                style={{ background: brand.colors.background }}
              >
                <div>
                  <h3 className="text-xl font-semibold" style={{ color: brand.colors.secondary }}>
                    {result.listing.name ?? "Untitled listing"}
                  </h3>
                  <p className="text-sm" style={{ color: brand.colors.muted }}>
                    {[result.listing.locality, result.listing.city].filter(Boolean).join(", ") ||
                      "Location unavailable"}
                    {result.listing.price
                      ? ` · ${result.listing.price}${result.listing.priceType ? ` ${result.listing.priceType}` : ""}`
                      : " · Price unavailable"}
                  </p>
                </div>
                <p className="text-sm" style={{ color: brand.colors.text }}>
                  {result.listing.amenities.length
                    ? result.listing.amenities.join(" · ")
                    : "No amenities listed."}
                </p>
                {result.listing.photos.length ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {result.listing.photos.slice(0, 8).map((photo) => (
                      <img
                        key={photo}
                        src={photo}
                        alt=""
                        className="h-28 w-full rounded-lg object-cover"
                      />
                    ))}
                  </div>
                ) : (
                  <p className="text-sm" style={{ color: brand.colors.muted }}>
                    No photographs found.
                  </p>
                )}
              </article>
            ) : (
              <article
                key={result.requestedUrl}
                className="rounded-2xl p-5"
                style={{ background: brand.colors.background }}
              >
                <p className="text-sm font-medium break-all">{result.requestedUrl}</p>
                <p className="mt-1 text-sm" role="alert" style={{ color: "#9B1C1C" }}>
                  {result.error}
                </p>
              </article>
            ),
          )}
        </section>
      ) : null}
      {results?.some((result) => result.ok) ? (
        <GenerationStudio
          key={results
            .filter((result) => result.ok)
            .map((result) => result.listing.id)
            .join(":")}
          listings={results.flatMap((result) =>
            result.ok ? [result.listing] : [],
          )}
        />
      ) : null}
    </div>
  );
}
