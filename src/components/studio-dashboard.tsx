"use client";

import { useState } from "react";
import { GenerationStudio } from "@/components/generation-studio";
import { AppShell } from "@/components/app-shell";
import { ExtractForm, type ListingSlot } from "@/components/extract-form";
import type { GenerationMode } from "@/types/generation";
import type {
  ExtractResponse,
  Listing,
  ListingExtractionResult,
} from "@/types/listing";

const EMPTY_SLOTS: ListingSlot[] = Array.from({ length: 4 }, () => ({
  url: "",
  status: "idle",
}));

export function StudioDashboard() {
  const [mode, setMode] = useState<GenerationMode>("smart-design");
  const [slots, setSlots] = useState<ListingSlot[]>(EMPTY_SLOTS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const listings = slots.flatMap((slot) => (slot.listing ? [slot.listing] : []));

  function updateUrl(index: number, url: string) {
    setSlots((current) =>
      current.map((slot, slotIndex) => {
        if (slotIndex !== index) return slot;
        const changed = slot.url.trim() !== url.trim();
        return {
          ...slot,
          url,
          ...(changed
            ? { status: "idle" as const, listing: undefined, error: undefined }
            : {}),
        };
      }),
    );
    setError(null);
  }

  function updateListing(updated: Listing) {
    setSlots((current) =>
      current.map((slot) =>
        slot.listing?.id === updated.id ? { ...slot, listing: updated } : slot,
      ),
    );
  }

  async function extract(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
                url: currentSlot.url,
                status: "success",
                listing: result.listing,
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

  return (
    <AppShell mode={mode}>
      <GenerationStudio
        listings={listings}
        mode={mode}
        onModeChange={setMode}
        listingPanel={
          <ExtractForm
            slots={slots}
            loading={loading}
            error={error}
            onUrlChange={updateUrl}
            onSubmit={extract}
            onListingChange={updateListing}
          />
        }
      />
    </AppShell>
  );
}
