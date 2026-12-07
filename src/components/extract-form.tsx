"use client";

import { ArrowRight, Link2 } from "lucide-react";
import { brand } from "@/lib/brand";
import type { Listing } from "@/types/listing";

export interface ListingSlot {
  url: string;
  status: "idle" | "loading" | "success" | "error";
  listing?: Listing;
  originalListing?: Listing;
  selectedPhotos?: string[];
  selected?: boolean;
  error?: string;
}

interface ExtractFormProps {
  slots: ListingSlot[];
  onUrlChange: (index: number, value: string) => void;
  onContinue: (event: React.FormEvent<HTMLFormElement>) => void;
}

export function ExtractForm({ slots, onUrlChange, onContinue }: ExtractFormProps) {
  return (
    <main
      className="flex min-h-screen items-center justify-center px-4 py-10"
      style={{ background: brand.colors.light, color: brand.colors.text }}
    >
      <section className="w-full max-w-[650px]">
        <header className="mb-10 flex flex-col items-center text-center">
          <div className="mb-7 rounded-full bg-white px-5 py-3 shadow-sm">
            <img src={brand.logo.path} alt={brand.logo.alt} className="h-9 w-auto" />
          </div>
          <p className="text-sm font-bold tracking-wide text-slate-500">
            GoFloaters Studio
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">
            Create workspace posts
          </h1>
          <p className="mt-3 max-w-lg text-sm leading-6 text-slate-600 sm:text-base">
            Add three or four GoFloaters listing links. We’ll extract verified
            details and photos for you to review.
          </p>
        </header>

        <form
          onSubmit={onContinue}
          className="rounded-3xl border bg-white p-5 shadow-sm sm:p-8"
          style={{ borderColor: brand.ui.border }}
        >
          <div className="mb-6 flex items-start gap-3">
            <span className="rounded-xl p-3" style={{ background: "#FFF6DF", color: brand.colors.secondary }}>
              <Link2 size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">Listing URLs</h2>
              <p className="mt-1 text-sm text-slate-500">
                Use individual coworking, meeting-space, or office-space pages, not search or directory links.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {slots.map((slot, index) => (
              <label key={index} className="block">
                <span className="mb-2 flex items-center justify-between text-sm font-semibold text-slate-700">
                  <span>
                    Listing {index + 1}
                    {index < 3 ? <span className="ml-1 text-red-600" aria-hidden="true">*</span> : null}
                  </span>
                  {index === 3 ? (
                    <span className="text-xs font-medium text-slate-400">Optional</span>
                  ) : null}
                </span>
                <input
                  type="url"
                  required={index < 3}
                  value={slot.url}
                  onChange={(event) => onUrlChange(index, event.target.value)}
                  inputMode="url"
                  placeholder="Individual GoFloaters listing URL"
                  aria-label={`GoFloaters listing URL ${index + 1}`}
                  aria-required={index < 3}
                  className="w-full rounded-xl border bg-white px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-amber-400 focus:ring-4 focus:ring-amber-100"
                  style={{ borderColor: brand.ui.border }}
                />
              </label>
            ))}
          </div>

          <div className="mt-7 flex flex-col-reverse items-center justify-between gap-4 sm:flex-row">
            <p className="text-xs text-slate-500">Three listings required · one optional</p>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-slate-950 transition hover:brightness-95 sm:w-auto"
              style={{ background: brand.colors.primary }}
            >
              Continue <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
