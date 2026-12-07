"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Edit3,
  Image as ImageIcon,
  LoaderCircle,
  MapPin,
  RotateCcw,
  Users,
  X,
} from "lucide-react";
import { brand } from "@/lib/brand";
import type { Listing } from "@/types/listing";
import type { ListingSlot } from "@/components/extract-form";

interface ListingReviewProps {
  slots: ListingSlot[];
  loading: boolean;
  error: string | null;
  finalized: boolean;
  onExtract: () => void;
  onBack: () => void;
  onReset: () => void;
  onToggleListing: (listingId: string, selected: boolean) => void;
  onApplyChanges: (index: number, listing: Listing, photos: string[]) => void;
  onFinalize: () => void;
  onReopen: () => void;
  onGenerate: () => void;
}

export function ListingReview({
  slots,
  loading,
  error,
  finalized,
  onExtract,
  onBack,
  onReset,
  onToggleListing,
  onApplyChanges,
  onFinalize,
  onReopen,
  onGenerate,
}: ListingReviewProps) {
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [notice, setNotice] = useState("");
  const readyCount = slots.filter((slot) => slot.listing).length;
  const selectedCount = slots.filter((slot) => slot.listing && slot.selected !== false).length;
  const editingSlot = editingIndex === null ? undefined : slots[editingIndex];

  function applyChanges(index: number, listing: Listing, photos: string[]) {
    onApplyChanges(index, listing, photos);
    setEditingIndex(null);
    setNotice("All changes applied");
  }

  function finalize() {
    onFinalize();
    setConfirmFinalize(false);
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-slate-200 bg-white px-5 py-6 md:flex">
        <div className="flex items-center gap-3">
          <div className="rounded-full bg-white px-3 py-2 shadow-sm ring-1 ring-slate-100">
            <img src={brand.logo.path} alt={brand.logo.alt} className="h-7 w-auto" />
          </div>
          <div>
            <p className="font-bold leading-tight">GoFloaters</p>
            <p className="text-xs text-slate-500">Studio</p>
          </div>
        </div>

        <div className="mt-10">
          <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Your project
          </p>
          <nav aria-label="Project workflow" className="space-y-2">
            <button
              type="button"
              onClick={onBack}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold">1</span>
              Add listing URLs
            </button>
            <div
              aria-current="step"
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold"
              style={{ background: "#FFF6DF", color: brand.colors.secondary }}
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold" style={{ background: brand.colors.primary }}>2</span>
              Review listings
            </div>
            <div className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-slate-400">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold">3</span>
              Generate posts
            </div>
          </nav>
        </div>

        <div className="mt-8 rounded-2xl bg-slate-50 p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600">Listings</span>
            <span className="font-bold">{readyCount} / 4</span>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm">
            <span className="text-slate-600">Selected</span>
            <span className="font-bold">{selectedCount}</span>
          </div>
        </div>

        <div className="mt-auto space-y-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onBack}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </button>
          <button
            type="button"
            onClick={onReset}
            className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
          >
            <RotateCcw size={16} aria-hidden="true" /> Reset project
          </button>
        </div>
      </aside>

      <main className="min-h-screen md:ml-64">
        <div className="border-b border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <img src={brand.logo.path} alt={brand.logo.alt} className="h-7 w-auto" />
              <span className="font-bold">GoFloaters Studio</span>
            </div>
            <span className="text-xs font-semibold text-slate-500">{selectedCount} selected</span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs">
            <span className="rounded-full px-2.5 py-1 font-semibold text-slate-500">1 · URLs</span>
            <span className="rounded-full px-2.5 py-1 font-bold text-slate-900" style={{ background: "#FFF6DF" }}>2 · Review</span>
            <span className="rounded-full px-2.5 py-1 text-slate-400">3 · Generate</span>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={onBack} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700">
              Back
            </button>
            <button type="button" onClick={onReset} className="rounded-lg px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">
              Reset project
            </button>
          </div>
        </div>

        <div className="mx-auto max-w-[1180px] px-4 pb-28 pt-6 sm:px-7 sm:pt-9">
          <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em]" style={{ color: brand.ui.teal }}>
                Step 02
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Review listings</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Extract workspace information, choose which listings to include, and check the photos before generating posts.
              </p>
            </div>
            {finalized ? (
              <button
                type="button"
                onClick={onReopen}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
              >
                Edit listings
              </button>
            ) : (
              <button
                type="button"
                disabled={!readyCount}
                onClick={() => setConfirmFinalize(true)}
                className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
                style={{ background: brand.colors.primary }}
              >
                Done editing?
              </button>
            )}
          </div>

          {notice ? (
            <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800" role="status">
              <CheckCircle2 size={17} aria-hidden="true" /> {notice}
            </div>
          ) : null}
          {error ? (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
              {error}
            </div>
          ) : null}

          <section className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:px-5">
            <div>
              <h2 className="font-bold">Listing information</h2>
              <p className="mt-1 text-sm text-slate-500">Your original URLs are preserved from the previous step.</p>
            </div>
            <button
              type="button"
              onClick={onExtract}
              disabled={loading || finalized}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: brand.colors.primary }}
            >
              {loading ? <LoaderCircle className="animate-spin" size={16} aria-hidden="true" /> : <MapPin size={16} aria-hidden="true" />}
              {loading ? "Extracting info" : "Extract info"}
            </button>
          </section>

          <div className="space-y-4">
            {slots.map((slot, index) => {
              const listing = slot.listing;
              if (!listing) {
                if (!slot.url) return null;
                return (
                  <article key={index} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 text-xs font-bold text-slate-400">{String(index + 1).padStart(2, "0")}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-800">{slot.url}</p>
                        <p className="mt-1 text-sm text-red-700" role="status">
                          {slot.status === "loading" ? "Extracting listing details…" : slot.error ?? "Select Extract info to load this listing."}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              }

              return (
                <ListingCard
                  key={listing.id}
                  index={index}
                  slot={slot}
                  finalized={finalized}
                  onToggle={(selected) => onToggleListing(listing.id, selected)}
                  onEdit={() => setEditingIndex(index)}
                />
              );
            })}
          </div>

          {!slots.some((slot) => slot.listing) ? (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
              <ImageIcon className="mx-auto mb-3 text-slate-400" size={28} aria-hidden="true" />
              <p className="font-semibold text-slate-800">No listing details yet</p>
              <p className="mt-1 text-sm text-slate-500">Select Extract info to retrieve the workspace details and photographs.</p>
            </div>
          ) : null}

          <div className="sticky bottom-4 z-10 mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur sm:px-5">
            <p className="text-sm text-slate-600">
              {finalized
                ? `${selectedCount} selected listing${selectedCount === 1 ? "" : "s"} ready`
                : "Confirm your listing details to continue."}
            </p>
            <button
              type="button"
              onClick={onGenerate}
              disabled={!finalized || selectedCount === 0}
              className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              style={{ background: brand.colors.primary }}
            >
              Generate for selected listings <ArrowRight size={17} aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>

      {editingSlot?.listing && editingIndex !== null ? (
        <ListingEditModal
          key={editingSlot.listing.id}
          index={editingIndex}
          listing={editingSlot.listing}
          originalListing={editingSlot.originalListing ?? editingSlot.listing}
          selectedPhotos={editingSlot.selectedPhotos ?? (editingSlot.originalListing ?? editingSlot.listing).photos}
          onCancel={() => setEditingIndex(null)}
          onApply={applyChanges}
        />
      ) : null}

      {confirmFinalize ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
          onClick={() => setConfirmFinalize(false)}
        >
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="finalize-title"
            aria-describedby="finalize-description"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="finalize-title" className="text-xl font-bold">Done editing?</h2>
            <p id="finalize-description" className="mt-2 text-sm leading-6 text-slate-600">
              Yes locks the listing details and selected photographs. You can still return to editing before generating.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmFinalize(false)}
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:bg-slate-50"
              >
                No, keep editing
              </button>
              <button
                type="button"
                onClick={finalize}
                className="rounded-xl px-4 py-2.5 text-sm font-bold text-slate-950"
                style={{ background: brand.colors.primary }}
              >
                Yes, finalize
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function ListingCard({
  index,
  slot,
  finalized,
  onToggle,
  onEdit,
}: {
  index: number;
  slot: ListingSlot;
  finalized: boolean;
  onToggle: (selected: boolean) => void;
  onEdit: () => void;
}) {
  const listing = slot.listing!;
  const photos = slot.selectedPhotos ?? listing.photos;
  return (
    <article className={`grid gap-4 rounded-2xl border bg-white p-4 shadow-sm sm:p-5 lg:grid-cols-[32px_minmax(220px,310px)_minmax(0,1fr)] ${slot.selected === false ? "border-slate-200 opacity-75" : "border-slate-200"}`}>
      <label className="flex items-start justify-start lg:pt-1" title="Include this listing in generation">
        <input
          type="checkbox"
          aria-label={`Select ${listing.name ?? `listing ${index + 1}`} for generation`}
          checked={slot.selected !== false}
          disabled={finalized}
          onChange={(event) => onToggle(event.target.checked)}
          className="mt-1 h-5 w-5 rounded accent-amber-400 disabled:opacity-60"
        />
      </label>

      <div>
        {photos.length ? (
          <div className="grid grid-cols-2 gap-2">
            {photos.slice(0, 4).map((photo, photoIndex) => (
              <img
                key={`${listing.id}-${photoIndex}`}
                src={photo}
                alt={`${listing.name ?? "Workspace"} photograph ${photoIndex + 1}`}
                className={`h-28 w-full rounded-xl object-cover ${photoIndex === 0 ? "col-span-2 h-40" : ""}`}
              />
            ))}
          </div>
        ) : (
          <div className="flex h-40 items-center justify-center rounded-xl bg-slate-100 text-sm text-slate-500">
            No selected photographs
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">
          {photos.length} of {(slot.originalListing ?? listing).photos.length} photos selected
        </p>
      </div>

      <div className="min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
              Listing {index + 1}
            </p>
            <h2 className="mt-1 break-words text-lg font-bold text-slate-900">
              {listing.name || "Workspace name not provided"}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600">
              <MapPin size={14} aria-hidden="true" />
              {[listing.locality, listing.city].filter(Boolean).join(", ") || "Location not provided"}
            </p>
          </div>
          <button
            type="button"
            onClick={onEdit}
            disabled={finalized}
            aria-label={`Edit ${listing.name ?? `listing ${index + 1}`}`}
            title={finalized ? "Return to editing to make changes" : "Edit listing"}
            className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Edit3 size={18} aria-hidden="true" />
          </button>
        </div>

        <dl className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
          <Detail icon={<Check size={15} />} label="Verified price">
            <span className="font-bold text-slate-900">{listing.price ?? "Not provided"}</span>
            {listing.priceType ? <span className="ml-1 text-slate-500"> {listing.priceType}</span> : null}
          </Detail>
          <Detail icon={<Clock3 size={15} />} label="Opening hours">
            {listing.openingHours ?? "Not provided"}
          </Detail>
          <Detail icon={<Users size={15} />} label="Number of seats">
            {listing.seats === null ? "Not provided" : `${listing.seats} ${listing.seats === 1 ? "seat" : "seats"}`}
          </Detail>
          <Detail icon={<CheckCircle2 size={15} />} label="Amenities">
            {listing.amenities.length
              ? listing.amenities.join(", ")
              : "Not provided"}
          </Detail>
        </dl>

        {slot.status === "error" && slot.error ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800" role="status">
            A refresh failed; the last successful extraction is kept. {slot.error}
          </p>
        ) : null}
      </div>
    </article>
  );
}

function Detail({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {icon} {label}
      </dt>
      <dd className="mt-1 break-words text-sm leading-5 text-slate-700">{children}</dd>
    </div>
  );
}

function ListingEditModal({
  index,
  listing,
  originalListing,
  selectedPhotos,
  onCancel,
  onApply,
}: {
  index: number;
  listing: Listing;
  originalListing: Listing;
  selectedPhotos: string[];
  onCancel: () => void;
  onApply: (index: number, listing: Listing, photos: string[]) => void;
}) {
  const [draft, setDraft] = useState(listing);
  const [amenitiesInput, setAmenitiesInput] = useState(listing.amenities.join(", "));
  const [photoSelection, setPhotoSelection] = useState(selectedPhotos);
  const [confirmApply, setConfirmApply] = useState(false);
  const [validationError, setValidationError] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement;
    titleRef.current?.focus();
    return () => {
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  function update<K extends keyof Listing>(key: K, value: Listing[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setValidationError("");
  }

  function confirmChanges() {
    if (draft.price && !/^₹(?:\d{1,3}(?:,\d{3})*|\d+)(?:\.\d+)?$/.test(draft.price)) {
      setValidationError("Enter a valid price, for example ₹24,000, or leave it blank.");
      setConfirmApply(false);
      return;
    }
    if (draft.seats !== null && (!Number.isInteger(draft.seats) || draft.seats < 0 || draft.seats > 999)) {
      setValidationError("Enter a whole number of seats from 0 to 999, or leave it blank.");
      setConfirmApply(false);
      return;
    }
    if (amenitiesInput.length > 7500) {
      setValidationError("Amenities must be 7,500 characters or fewer.");
      setConfirmApply(false);
      return;
    }
    const amenities = amenitiesInput
      .split(",")
      .map((amenity) => amenity.trim())
      .filter(Boolean)
    if (amenities.length > 40) {
      setValidationError("A listing can have no more than 40 amenities.");
      setConfirmApply(false);
      return;
    }
    if (amenities.some((amenity) => amenity.length > 180)) {
      setValidationError("Each amenity must be 180 characters or fewer.");
      setConfirmApply(false);
      return;
    }
    const applied = { ...draft, amenities, photos: photoSelection };
    onApply(index, applied, photoSelection);
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-3 sm:p-6"
      onClick={onCancel}
      onKeyDown={(event) => {
        if (event.key === "Escape") onCancel();
        if (event.key !== "Tab") return;
        const focusable = event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-listing-title"
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Listing {index + 1}</p>
            <h2 ref={titleRef} id="edit-listing-title" tabIndex={-1} className="mt-1 text-xl font-bold">Edit workspace details</h2>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close edit listing dialog" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6 px-5 py-5 sm:px-7">
          <div className="grid gap-4 sm:grid-cols-2">
            <EditField label="Workspace name" value={draft.name ?? ""} maxLength={180} onChange={(value) => update("name", value || null)} />
            <EditField label="Locality" value={draft.locality ?? ""} maxLength={180} onChange={(value) => update("locality", value || null)} />
            <EditField label="City" value={draft.city ?? ""} maxLength={180} onChange={(value) => update("city", value || null)} />
            <EditField label="Verified price (INR)" value={draft.price ?? ""} maxLength={32} placeholder="₹24,000" onChange={(value) => update("price", value || null)} />
            <label className="block text-sm font-semibold text-slate-700">
              Price basis
              <select
                value={draft.priceType ?? ""}
                onChange={(event) => update("priceType", (event.target.value || null) as Listing["priceType"])}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              >
                <option value="">Not provided</option>
                {["per hour", "per day", "per week", "per month", "per year"].map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <EditField label="Opening hours" value={draft.openingHours ?? ""} maxLength={500} placeholder="Not provided" onChange={(value) => update("openingHours", value || null)} />
            <EditField label="Number of seats" value={draft.seats === null ? "" : String(draft.seats)} maxLength={3} type="number" placeholder="Not provided" onChange={(value) => update("seats", value === "" ? null : Number(value))} />
            <label className="block text-sm font-semibold text-slate-700 sm:col-span-2">
              Amenities (comma-separated)
              <textarea
                value={amenitiesInput}
                maxLength={7500}
                rows={3}
                onChange={(event) => {
                  setAmenitiesInput(event.target.value);
                  setValidationError("");
                }}
                className="mt-1.5 w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              />
            </label>
          </div>

          <section>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-bold">Choose photographs</h3>
                <p className="mt-1 text-xs text-slate-500">Checked photos are sent with this listing to generation.</p>
              </div>
              <span className="text-xs font-semibold text-slate-500">{photoSelection.length} selected</span>
            </div>
            {originalListing.photos.length ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {originalListing.photos.map((photo, photoIndex) => {
                  const checked = photoSelection.includes(photo);
                  return (
                    <label key={`${listing.id}-photo-${photoIndex}`} className="relative block cursor-pointer overflow-hidden rounded-xl border border-slate-200 focus-within:ring-4 focus-within:ring-amber-200">
                      <img src={photo} alt={`Workspace photograph ${photoIndex + 1}`} className="h-32 w-full object-cover" />
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Include workspace photograph ${photoIndex + 1}`}
                        onChange={(event) => setPhotoSelection((current) =>
                          event.target.checked
                            ? [...current, photo]
                            : current.filter((entry) => entry !== photo),
                        )}
                        className="absolute right-2 top-2 h-5 w-5 rounded accent-amber-400"
                      />
                      {checked ? <span className="absolute bottom-2 left-2 rounded-full bg-white/95 px-2 py-1 text-[10px] font-bold text-slate-800">Selected</span> : null}
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">No photographs were extracted for this listing.</p>
            )}
          </section>

          {validationError ? <p className="text-sm text-red-700" role="alert">{validationError}</p> : null}
        </div>

        <div className="sticky bottom-0 flex flex-col-reverse gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:flex-row sm:justify-end sm:px-7">
          <button type="button" onClick={onCancel} className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold hover:bg-slate-50">
            Cancel
          </button>
          <button
            type="button"
            onClick={() => setConfirmApply(true)}
            className="rounded-xl px-5 py-2.5 text-sm font-bold text-slate-950"
            style={{ background: brand.colors.primary }}
          >
            Apply changes
          </button>
        </div>

        {confirmApply ? (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/35 p-4">
            <section role="alertdialog" aria-modal="true" aria-labelledby="apply-confirm-title" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
              <h3 id="apply-confirm-title" className="font-bold">Apply these changes?</h3>
              <p className="mt-2 text-sm text-slate-600">Your original extracted values will remain unchanged.</p>
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmApply(false)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">
                  Keep editing
                </button>
                <button type="button" onClick={confirmChanges} className="rounded-lg px-3 py-2 text-sm font-bold text-slate-950" style={{ background: brand.colors.primary }}>
                  Confirm apply
                </button>
              </div>
            </section>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function EditField({
  label,
  value,
  maxLength,
  placeholder,
  type = "text",
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  placeholder?: string;
  type?: "text" | "number";
  onChange: (value: string) => void;
}) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <input
        type={type}
        value={value}
        maxLength={type === "text" ? maxLength : undefined}
        min={type === "number" ? 0 : undefined}
        max={type === "number" ? 999 : undefined}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-normal outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
      />
    </label>
  );
}
