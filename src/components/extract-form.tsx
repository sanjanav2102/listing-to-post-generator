"use client";

import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  LoaderCircle,
  MapPin,
  Sparkles,
} from "lucide-react";
import { brand } from "@/lib/brand";
import type { Listing } from "@/types/listing";

export interface ListingSlot {
  url: string;
  status: "idle" | "loading" | "success" | "error";
  listing?: Listing;
  error?: string;
}

interface ExtractFormProps {
  slots: ListingSlot[];
  loading: boolean;
  error: string | null;
  onUrlChange: (index: number, value: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onListingChange: (listing: Listing) => void;
}

const SAMPLE_URLS = [
  "https://gofloaters.com/coworking-space/gooffice-1418-open-desks-anna-nagar-chennai/",
  "https://gofloaters.com/coworking-space/gooffice-1727-open-desks-guindy-chennai/",
  "https://gofloaters.com/coworking-space/gooffice-1658-open-desks-perungudi-chennai/",
  "https://gofloaters.com/coworking-space/gooffice-1484-5-seater-private-cabin-nungambakkam-chennai/",
];

export function ExtractForm({
  slots,
  loading,
  error,
  onUrlChange,
  onSubmit,
  onListingChange,
}: ExtractFormProps) {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" style={{ borderColor: brand.ui.border }}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: brand.ui.teal }}>
              Step 01
            </p>
            <h2 className="text-lg font-bold" style={{ color: brand.ui.navy }}>
              Add workspace listings
            </h2>
            <p className="mt-1 text-sm leading-5 text-slate-500">
              Paste 3 or 4 individual GoFloaters listing URLs.
            </p>
          </div>
          <span className="rounded-xl p-2.5" style={{ background: "#FFF6DF", color: brand.ui.navy }}>
            <MapPin size={19} aria-hidden="true" />
          </span>
        </div>

        <form onSubmit={onSubmit} className="space-y-3">
          {slots.map((slot, index) => (
            <label key={index} className="block">
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
                <span>Listing {index + 1}{index < 3 ? <span className="ml-1 text-red-600">*</span> : null}</span>
                <span className="flex items-center gap-1 font-medium">
                  {slot.status === "loading" ? (
                    <><LoaderCircle className="animate-spin" size={13} /> Extracting</>
                  ) : slot.status === "success" ? (
                    <><CheckCircle2 size={13} style={{ color: "#168653" }} /> Ready</>
                  ) : slot.status === "error" ? (
                    <><AlertCircle size={13} className="text-red-600" /> Issue</>
                  ) : index === 3 ? (
                    <span className="text-slate-400">Optional</span>
                  ) : null}
                </span>
              </span>
              <input
                type="url"
                required={index < 3}
                value={slot.url}
                onChange={(event) => onUrlChange(index, event.target.value)}
                inputMode="url"
                placeholder="https://gofloaters.com/coworking-space/..."
                aria-label={`GoFloaters listing URL ${index + 1}`}
                className="w-full rounded-xl border bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-sky-600 focus:ring-4 focus:ring-sky-100 disabled:bg-slate-50"
                style={{ borderColor: slot.status === "error" ? "#FCA5A5" : brand.ui.border }}
                disabled={loading}
              />
              {slot.error ? (
                <span className="mt-1 block text-xs text-red-700" role="alert">
                  {slot.error}
                  {slot.listing ? " Previous successful details are kept." : ""}
                </span>
              ) : null}
            </label>
          ))}

          <button
            type="button"
            className="text-xs font-semibold underline underline-offset-2"
            style={{ color: brand.ui.teal }}
            onClick={() => SAMPLE_URLS.forEach((url, index) => onUrlChange(index, url))}
            disabled={loading}
          >
            Use the four supplied sample listings
          </button>

          {error ? (
            <div className="flex gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
              <AlertCircle className="mt-0.5 shrink-0" size={16} aria-hidden="true" />
              <p>{error}</p>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:brightness-95 disabled:opacity-60"
            style={{ background: brand.colors.primary }}
          >
            {loading ? (
              <><LoaderCircle className="animate-spin" size={17} /> Extracting listings</>
            ) : (
              <><Sparkles size={16} /> Extract listing details</>
            )}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" style={{ borderColor: brand.ui.border }}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: brand.ui.teal }}>
              Step 02
            </p>
            <h2 className="text-lg font-bold" style={{ color: brand.ui.navy }}>
              Verify extracted details
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            {slots.filter((slot) => slot.listing).length} ready
          </span>
        </div>

        {slots.every((slot) => !slot.listing) ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-5 text-center">
            <ImageIcon className="mx-auto mb-2 text-slate-400" size={22} aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">Listing details will appear here</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Review and correct extracted names, locations, prices and amenities before creating posts.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {slots.map((slot, index) => {
              const listing = slot.listing;
              if (!listing) {
                if (slot.status !== "error") return null;
                return (
                  <div key={index} className="rounded-xl border border-red-100 bg-red-50/60 p-3">
                    <p className="text-sm font-semibold text-slate-800">Listing {index + 1}</p>
                    <p className="mt-1 text-xs text-red-700">{slot.error ?? "Extraction failed."}</p>
                  </div>
                );
              }
              const change = (patch: Partial<Listing>) =>
                onListingChange({ ...listing, ...patch });

              return (
                <details
                  key={listing.id}
                  className="group rounded-xl border border-slate-200 bg-white"
                  open={index === slots.findIndex((entry) => entry.listing)}
                >
                  <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
                    {listing.photos[0] ? (
                      <img
                        src={listing.photos[0]}
                        alt=""
                        className="h-12 w-14 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                        <ImageIcon size={17} aria-hidden="true" />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-slate-800">
                        {listing.name || "Workspace name missing"}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-slate-500">
                        {[listing.locality, listing.city].filter(Boolean).join(", ") || "Location missing"}
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-slate-400 group-open:rotate-180">⌄</span>
                  </summary>
                  <div className="space-y-3 border-t border-slate-100 p-3">
                    <TextField
                      label="Workspace name"
                      value={listing.name ?? ""}
                      maxLength={180}
                      placeholder="Not found"
                      onChange={(value) => change({ name: value || null })}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <TextField
                        label="Locality"
                        value={listing.locality ?? ""}
                        maxLength={180}
                        placeholder="Not found"
                        onChange={(value) => change({ locality: value || null })}
                      />
                      <TextField
                        label="City"
                        value={listing.city ?? ""}
                        maxLength={180}
                        placeholder="Not found"
                        onChange={(value) => change({ city: value || null })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <TextField
                        label="Verified price"
                        value={listing.price ?? ""}
                        maxLength={32}
                        placeholder="₹24,000"
                        onChange={(value) => change({ price: value || null })}
                      />
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Price basis
                        <select
                          value={listing.priceType ?? ""}
                          onChange={(event) => change({ priceType: event.target.value || null })}
                          className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-normal text-slate-800 outline-none focus:border-sky-600"
                        >
                          <option value="">Not specified</option>
                          {["per hour", "per day", "per week", "per month", "per year"].map((item) => (
                            <option key={item} value={item}>{item}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Amenities (comma-separated)
                      <textarea
                        value={listing.amenities.join(", ")}
                        maxLength={7_500}
                        rows={3}
                        onChange={(event) => {
                          const amenities = event.target.value
                            .split(/[,\n]/)
                            .map((amenity) => amenity.trim())
                            .filter(Boolean);
                          change({ amenities });
                        }}
                        className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-normal text-slate-800 outline-none focus:border-sky-600"
                      />
                    </label>
                    {listing.photos.length ? (
                      <div>
                        <p className="mb-1.5 text-[11px] font-semibold text-slate-600">
                          Extracted photographs ({listing.photos.length})
                        </p>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                          {listing.photos.slice(0, 8).map((photo, photoIndex) => (
                            <img
                              key={`${listing.id}-${photoIndex}`}
                              src={photo}
                              alt={`Workspace photograph ${photoIndex + 1}`}
                              className="h-14 w-16 shrink-0 rounded-lg object-cover"
                            />
                          ))}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700">No photographs were found for this listing.</p>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function TextField({
  label,
  value,
  maxLength,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-[11px] font-semibold text-slate-600">
      {label}
      <input
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-normal text-slate-800 outline-none focus:border-sky-600"
      />
    </label>
  );
}
