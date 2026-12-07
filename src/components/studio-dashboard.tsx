"use client";

import { useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { ExtractForm, type ListingSlot } from "@/components/extract-form";
import { GenerationStudio } from "@/components/generation-studio";
import { ListingReview } from "@/components/listing-review";
import type {
  ExtractResponse,
  Listing,
  ListingExtractionResult,
} from "@/types/listing";

type StudioPage = "urls" | "review" | "generation";

const EMPTY_SLOTS: ListingSlot[] = Array.from({ length: 4 }, () => ({
  url: "",
  status: "idle",
  selected: true,
}));

export function StudioDashboard() {
  const [page, setPage] = useState<StudioPage>("urls");
  const [slots, setSlots] = useState<ListingSlot[]>(EMPTY_SLOTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finalized, setFinalized] = useState(false);

  const selectedListings = slots.flatMap((slot) =>
    slot.listing && slot.selected !== false
      ? [{ ...slot.listing, photos: slot.selectedPhotos ?? slot.listing.photos }]
      : [],
  );

  function updateUrl(index: number, url: string) {
    setSlots((current) =>
      current.map((slot, slotIndex) => {
        if (slotIndex !== index) return slot;
        const changed = slot.url.trim() !== url.trim();
        return {
          ...slot,
          url,
          ...(changed
            ? {
                status: "idle" as const,
                listing: undefined,
                originalListing: undefined,
                selectedPhotos: undefined,
                error: undefined,
              }
            : {}),
        };
      }),
    );
    setFinalized(false);
    setError(null);
  }

  function continueToReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const urls = slots.map((slot) => slot.url.trim()).filter(Boolean);
    if (urls.length < 3 || urls.length > 4) {
      setError("Enter three or four listing URLs to continue.");
      return;
    }
    setError(null);
    setPage("review");
  }

  function toggleListing(listingId: string, selected: boolean) {
    if (finalized) return;
    setSlots((current) =>
      current.map((slot) =>
        slot.listing?.id === listingId ? { ...slot, selected } : slot,
      ),
    );
  }

  function applyListingChanges(index: number, listing: Listing, photos: string[]) {
    setSlots((current) =>
      current.map((slot, slotIndex) =>
        slotIndex === index
          ? {
              ...slot,
              listing: { ...listing, photos: [...photos] },
              selectedPhotos: [...photos],
            }
          : slot,
      ),
    );
    setFinalized(false);
  }

  async function extract() {
    const requestSlots = slots
      .map((slot, index) => ({ slot, index }))
      .filter(({ slot }) => slot.url.trim());
    if (requestSlots.length < 3 || requestSlots.length > 4) {
      setError("Enter three or four listing URLs before extracting.");
      return;
    }

    setLoading(true);
    setError(null);
    setSlots((current) =>
      current.map((slot, index) =>
        requestSlots.some((entry) => entry.index === index)
          ? { ...slot, status: "loading", error: undefined }
          : slot,
      ),
    );

    try {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          urls: requestSlots.map(({ slot }) => slot.url.trim()),
        }),
      });
      const body = (await response.json()) as ExtractResponse & {
        error?: string;
      };
      if (!response.ok) {
        const message = body.error ?? "Extraction could not validate these URLs.";
        setError(message);
        setSlots((current) =>
          current.map((slot, index) =>
            requestSlots.some((entry) => entry.index === index)
              ? { ...slot, status: "error", error: message }
              : slot,
          ),
        );
        return;
      }

      if (!Array.isArray(body.results) || body.results.length !== requestSlots.length) {
        throw new Error("The extraction API returned an incomplete result.");
      }

      setSlots((current) => {
        const next = [...current];
        body.results.forEach((result: ListingExtractionResult, resultIndex) => {
          const slotIndex = requestSlots[resultIndex].index;
          const currentSlot = next[slotIndex];
          next[slotIndex] = result.ok
            ? {
                ...currentSlot,
                status: "success",
                listing: result.listing,
                originalListing: result.listing,
                selectedPhotos: [...result.listing.photos],
                selected: currentSlot.selected ?? true,
              }
            : {
                ...currentSlot,
                status: "error",
                error: result.error,
              };
        });
        return next;
      });
    } catch (requestError) {
      const message =
        requestError instanceof Error
          ? requestError.message
          : "Could not reach the extraction API.";
      setError(message);
      setSlots((current) =>
        current.map((slot, index) =>
          requestSlots.some((entry) => entry.index === index)
            ? { ...slot, status: "error", error: message }
            : slot,
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  function resetProject() {
    if (!window.confirm("Reset this project and clear all listing URLs and edits?")) return;
    setSlots(EMPTY_SLOTS);
    setError(null);
    setFinalized(false);
    setPage("urls");
  }

  function returnToReview() {
    setFinalized(false);
    setPage("review");
  }

  if (page === "urls") {
    return (
      <ExtractForm
        slots={slots}
        onUrlChange={updateUrl}
        onContinue={continueToReview}
      />
    );
  }

  if (page === "review") {
    return (
      <ListingReview
        slots={slots}
        loading={loading}
        error={error}
        finalized={finalized}
        onExtract={() => void extract()}
        onBack={() => {
          setFinalized(false);
          setPage("urls");
        }}
        onReset={resetProject}
        onToggleListing={toggleListing}
        onApplyChanges={applyListingChanges}
        onFinalize={() => setFinalized(true)}
        onReopen={() => setFinalized(false)}
        onGenerate={() => setPage("generation")}
      />
    );
  }

  return (
    <AppShell mode="ai-creative" hideHeader>
      <GenerationStudio
        listings={selectedListings}
        onBackToReview={returnToReview}
      />
    </AppShell>
  );
}
