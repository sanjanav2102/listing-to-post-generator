"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  Link2,
  LoaderCircle,
  Palette,
  RefreshCw,
  Share2,
  Sparkles,
} from "lucide-react";
import {
  brand,
  designFontIds,
  designLayoutIds,
  designThemeIds,
} from "@/lib/brand";
import {
  POSTER_FORMATS,
  POSTER_FORMAT_IDS,
  type PosterFormatId,
} from "@/lib/generation/formats";
import { MAX_CREATIVE_REFERENCE_IMAGES } from "@/lib/generation/limits";
import { PostPreview } from "@/components/post-preview";
import type { Listing } from "@/types/listing";
import type {
  AICreativeResponse,
  GenerateErrorResponse,
  ChannelCaptions,
  PostDesign,
  SmartDesignResponse,
} from "@/types/generation";

interface GenerationStudioProps {
  listings: Listing[];
  onBackToReview: () => void;
}

interface Capabilities {
  aiCreativeAvailable: boolean;
}

type CreativeStatus =
  | "queued"
  | "generating"
  | "complete"
  | "error"
  | "not-attempted";

interface CreativeAttemptFailure {
  code: string;
  message: string;
}

const INITIAL_CAPABILITIES: Capabilities = { aiCreativeAvailable: false };
const STOP_BATCH_ERROR_CODES = new Set([
  "api_key_missing",
  "api_key_invalid",
  "provider_access_denied",
  "paid_generation_disabled",
  "model_unavailable",
  "quota_exceeded",
  "generation_busy",
  "rate_limited",
  "provider_request_rejected",
]);
const VALID_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

async function requestCopyDesigns(
  listings: Listing[],
  preferences: string,
): Promise<Pick<SmartDesignResponse, "designs" | "channelCaptions">> {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "smart-design",
      listings,
      preferences: preferences || undefined,
    }),
  });
  let body: SmartDesignResponse | GenerateErrorResponse;
  try {
    body = (await response.json()) as
      | SmartDesignResponse
      | GenerateErrorResponse;
  } catch {
    throw new Error(
      `The copywriter returned an unreadable response (HTTP ${response.status}).`,
    );
  }
  if (!response.ok || "error" in body) {
    throw new Error(
      "error" in body
        ? formatGenerateError(body)
        : `Copy drafting failed (HTTP ${response.status}).`,
    );
  }
  if (body.provider !== "smart-design" || body.designs.length !== listings.length) {
    throw new Error("The copywriter did not return one design per selected listing.");
  }

  const listingById = new Map(listings.map((listing) => [listing.id, listing]));
  const designsById = new Map<string, PostDesign>();
  for (const design of body.designs) {
    const listing = listingById.get(design.listingId);
    if (
      !listing ||
      designsById.has(design.listingId) ||
      (listing.photos.length === 0 && design.selectedPhotoIndex !== -1) ||
      (listing.photos.length > 0 &&
        (design.selectedPhotoIndex < 0 ||
          design.selectedPhotoIndex >= listing.photos.length))
    ) {
      throw new Error("The copywriter returned an invalid listing or photo reference.");
    }
    designsById.set(design.listingId, design);
  }

  const orderedDesigns: PostDesign[] = [];
  for (const listing of listings) {
    const design = designsById.get(listing.id);
    if (!design) throw new Error("The copywriter omitted a selected listing.");
    orderedDesigns.push(design);
  }
  return {
    designs: orderedDesigns,
    channelCaptions: body.channelCaptions,
  };
}

function formatGenerateError(body: GenerateErrorResponse): string {
  const details = body.issues
    ?.slice(0, 3)
    .map((issue) => `${issue.path || "request"}: ${issue.message}`)
    .join("; ");
  return details ? `${body.error.message} (${details})` : body.error.message;
}

export function GenerationStudio({
  listings,
  onBackToReview,
}: GenerationStudioProps) {
  const [capabilities, setCapabilities] = useState(INITIAL_CAPABILITIES);
  const [checkingCapabilities, setCheckingCapabilities] = useState(true);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState(
    () => new Set(listings.map((listing) => listing.id)),
  );
  const [generationSnapshot, setGenerationSnapshot] = useState<Listing[] | null>(
    null,
  );
  const [generationStarted, setGenerationStarted] = useState(false);
  const [runActive, setRunActive] = useState(false);
  const [copyBusy, setCopyBusy] = useState(false);
  const [serviceBlocked, setServiceBlocked] = useState(false);
  const [runMessage, setRunMessage] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [creativeBrief, setCreativeBrief] = useState("");
  const [designs, setDesigns] = useState<PostDesign[]>([]);
  const [channelCaptions, setChannelCaptions] =
    useState<ChannelCaptions | null>(null);
  const [progress, setProgress] = useState<Record<string, CreativeStatus>>({});
  const [creativeImages, setCreativeImages] = useState<
    Record<string, AICreativeResponse["image"]>
  >({});
  const [creativeModels, setCreativeModels] = useState<Record<string, string>>(
    {},
  );
  const [creativeErrors, setCreativeErrors] = useState<Record<string, string>>(
    {},
  );
  const [creativeErrorCodes, setCreativeErrorCodes] = useState<
    Record<string, string>
  >({});
  const [slideIndex, setSlideIndex] = useState(0);
  const [applyStyleToAll, setApplyStyleToAll] = useState(false);
  const [selectedPosterIds, setSelectedPosterIds] = useState(
    () => new Set(listings.map((listing) => listing.id)),
  );
  const [exporting, setExporting] = useState<
    "current" | "selected" | "all" | "share" | null
  >(null);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [shareMessage, setShareMessage] = useState<string | null>(null);
  const [posterFormat, setPosterFormat] = useState<PosterFormatId>("square");
  const [formatFinalized, setFormatFinalized] = useState(false);
  const [previewScale, setPreviewScale] = useState(0.5);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const visibleRendererRef = useRef<HTMLDivElement>(null);
  const exportRenderersRef = useRef(new Map<string, HTMLDivElement>());
  const runLockRef = useRef(false);
  const downloadMenuRef = useRef<HTMLDivElement>(null);

  const selectedListings = useMemo(
    () => listings.filter((listing) => selectedIds.has(listing.id)),
    [listings, selectedIds],
  );
  const activeListings = useMemo(
    () => generationSnapshot ?? [],
    [generationSnapshot],
  );
  const activeSlides = useMemo(
    () =>
      activeListings.map((listing) => ({
        listing,
        design: designs.find((design) => design.listingId === listing.id),
      })),
    [activeListings, designs],
  );
  const safeSlideIndex = Math.min(
    slideIndex,
    Math.max(0, activeSlides.length - 1),
  );
  const currentSlide = activeSlides[safeSlideIndex];
  const currentListing = currentSlide?.listing;
  const currentDesign = currentSlide?.design;
  const currentImage = currentListing
    ? creativeImages[currentListing.id]
    : undefined;
  const currentFormat = POSTER_FORMATS[posterFormat];
  const previewMaxWidth = Math.min(
    760,
    (760 * currentFormat.width) / currentFormat.height,
  );
  const selectedPhotoIssue = selectedListings.find(
    (listing) => listing.photos.length === 0,
  )
    ? "Every selected listing must have at least one selected photograph. Return to Page 2 to update it."
    : selectedListings.find(
          (listing) => listing.photos.length > MAX_CREATIVE_REFERENCE_IMAGES,
        )
      ? `A listing has more than ${MAX_CREATIVE_REFERENCE_IMAGES} selected photos. Return to Page 2 and deselect photos before generating.`
      : null;
  const generatedCount = Object.keys(creativeImages).filter((listingId) =>
    activeListings.some((listing) => listing.id === listingId),
  ).length;
  const selectedPosterCount = activeSlides.filter(
    ({ listing }) =>
      selectedPosterIds.has(listing.id) && Boolean(creativeImages[listing.id]),
  ).length;

  useEffect(() => {
    let active = true;
    async function checkCapabilities() {
      try {
        const response = await fetch("/api/generate", { method: "GET" });
        if (!response.ok) {
          throw new Error("Could not check Nano Banana availability.");
        }
        const data = (await response.json()) as Partial<Capabilities>;
        if (active) {
          setCapabilities({
            aiCreativeAvailable: data.aiCreativeAvailable === true,
          });
        }
      } catch {
        if (active) {
          setCapabilityError(
            "Nano Banana availability could not be checked. Refresh the page to try again.",
          );
        }
      } finally {
        if (active) setCheckingCapabilities(false);
      }
    }
    void checkCapabilities();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const frame = previewFrameRef.current;
    if (!frame) return;
    const updateScale = () => {
      setPreviewScale(Math.min(1, frame.clientWidth / 1080));
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [generationStarted, posterFormat]);

  useEffect(() => {
    if (!downloadMenuOpen) return;
    function closeMenu(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !downloadMenuRef.current?.contains(event.target)
      ) {
        setDownloadMenuOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setDownloadMenuOpen(false);
    }
    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [downloadMenuOpen]);

  function toggleListing(listingId: string) {
    if (generationStarted || runActive || runLockRef.current) return;
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(listingId)) next.delete(listingId);
      else next.add(listingId);
      return next;
    });
  }

  async function generateOne(
    listing: Listing,
    design: PostDesign,
  ): Promise<CreativeAttemptFailure | null> {
    setProgress((current) => ({ ...current, [listing.id]: "generating" }));
    setCreativeErrors((current) => {
      const next = { ...current };
      delete next[listing.id];
      return next;
    });
    setCreativeErrorCodes((current) => {
      const next = { ...current };
      delete next[listing.id];
      return next;
    });
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "ai-creative",
          listing,
          design,
          preferences: creativeBrief.trim() || undefined,
        }),
      });
      let body: AICreativeResponse | GenerateErrorResponse;
      try {
        body = (await response.json()) as
          | AICreativeResponse
          | GenerateErrorResponse;
      } catch {
        throw new Error(
          `Nano Banana returned an unreadable response (HTTP ${response.status}).`,
        );
      }

      if (!response.ok || "error" in body || !("image" in body)) {
        const failure =
          "error" in body
            ? { ...body.error, message: formatGenerateError(body) }
            : {
                code: "unexpected_response",
                message: `Nano Banana generation failed (HTTP ${response.status}).`,
              };
        setCreativeErrors((current) => ({
          ...current,
          [listing.id]: failure.message,
        }));
        setCreativeErrorCodes((current) => ({
          ...current,
          [listing.id]: failure.code,
        }));
        setProgress((current) => ({ ...current, [listing.id]: "error" }));
        if (STOP_BATCH_ERROR_CODES.has(failure.code)) {
          setServiceBlocked(true);
        }
        return failure;
      }

      if (
        body.provider !== "ai-creative" ||
        body.listingId !== listing.id ||
        body.design.listingId !== listing.id ||
        !VALID_IMAGE_MIME_TYPES.has(body.image.mimeType) ||
        !body.image.data
      ) {
        const failure = {
          code: "invalid_response",
          message:
            "Nano Banana returned an invalid poster response for this listing.",
        };
        setCreativeErrors((current) => ({
          ...current,
          [listing.id]: failure.message,
        }));
        setCreativeErrorCodes((current) => ({
          ...current,
          [listing.id]: failure.code,
        }));
        setProgress((current) => ({ ...current, [listing.id]: "error" }));
        return failure;
      }

      setCreativeImages((current) => ({
        ...current,
        [listing.id]: body.image,
      }));
      setCreativeModels((current) => ({ ...current, [listing.id]: body.model }));
      setProgress((current) => ({ ...current, [listing.id]: "complete" }));
      setCreativeErrors((current) => {
        const next = { ...current };
        delete next[listing.id];
        return next;
      });
      setCreativeErrorCodes((current) => {
        const next = { ...current };
        delete next[listing.id];
        return next;
      });
      return null;
    } catch (error) {
      const failure = {
        code: "request_failed",
        message:
          error instanceof Error
            ? error.message
            : "Nano Banana generation failed. Please try again.",
      };
      setCreativeErrors((current) => ({
        ...current,
        [listing.id]: failure.message,
      }));
      setCreativeErrorCodes((current) => ({
        ...current,
        [listing.id]: failure.code,
      }));
      setProgress((current) => ({ ...current, [listing.id]: "error" }));
      return failure;
    }
  }

  async function generateAll() {
    if (
      runLockRef.current ||
      runActive ||
      checkingCapabilities ||
      !capabilities.aiCreativeAvailable ||
      !selectedListings.length ||
      selectedPhotoIssue
    ) {
      return;
    }
    runLockRef.current = true;
    setRunActive(true);
    setCopyBusy(true);
    setRunMessage(null);
    setCopyMessage(null);
    const snapshot = selectedListings.map((listing) => ({
      ...listing,
      amenities: [...listing.amenities],
      photos: [...listing.photos],
    }));
    let imageRequestsStarted = false;
    try {
      const draftedCopy = await requestCopyDesigns(
        snapshot,
        creativeBrief.trim(),
      );
      setGenerationSnapshot(snapshot);
      setSelectedPosterIds(new Set(snapshot.map((listing) => listing.id)));
      setDesigns(draftedCopy.designs);
      setChannelCaptions(draftedCopy.channelCaptions);
      setGenerationStarted(true);
      setProgress(
        Object.fromEntries(
          snapshot.map((listing) => [listing.id, "queued" as CreativeStatus]),
        ),
      );
      setCopyBusy(false);

      for (let index = 0; index < snapshot.length; index += 1) {
        imageRequestsStarted = true;
        const failure = await generateOne(
          snapshot[index],
          draftedCopy.designs[index],
        );
        if (failure && STOP_BATCH_ERROR_CODES.has(failure.code)) {
          setRunMessage(
            `${failure.message} No further paid generation requests were sent.`,
          );
          setProgress((current) => {
            const next = { ...current };
            for (let remaining = index + 1; remaining < snapshot.length; remaining += 1) {
              next[snapshot[remaining].id] = "not-attempted";
            }
            return next;
          });
          break;
        }
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not draft GoFloaters copy.";
      setRunMessage(
        `${message}${imageRequestsStarted ? "" : " No paid image requests were sent."}`,
      );
    } finally {
      setCopyBusy(false);
      setRunActive(false);
      runLockRef.current = false;
    }
  }

  async function draftCurrentCopy() {
    if (
      runLockRef.current ||
      runActive ||
      copyBusy ||
      !currentListing ||
      !currentDesign
    ) {
      return;
    }
    runLockRef.current = true;
    setRunActive(true);
    setCopyBusy(true);
    setRunMessage(null);
    setCopyMessage(null);
    try {
      const draftedCopy = await requestCopyDesigns(
        activeListings,
        creativeBrief.trim(),
      );
      const draft = draftedCopy.designs.find(
        (design) => design.listingId === currentListing.id,
      );
      if (!draft) throw new Error("The copywriter returned no design.");
      setDesigns((current) =>
        current.map((design) =>
          design.listingId === currentListing.id
            ? {
                ...design,
                headline: draft.headline,
                caption: draft.caption,
                cta: draft.cta,
                hashtags: draft.hashtags,
              }
            : design,
        ),
      );
      setChannelCaptions(draftedCopy.channelCaptions);
      setFormatFinalized(false);
      setCopyMessage(
        "Fresh copy and carousel captions applied. Other poster edits and style choices were kept.",
      );
    } catch (error) {
      setRunMessage(
        error instanceof Error
          ? error.message
          : "Could not draft fresh GoFloaters copy.",
      );
    } finally {
      setCopyBusy(false);
      setRunActive(false);
      runLockRef.current = false;
    }
  }

  async function retryListing(listingId: string) {
    if (runLockRef.current || runActive || serviceBlocked) return;
    const listing = activeListings.find((item) => item.id === listingId);
    const design = designs.find((item) => item.listingId === listingId);
    if (!listing || !design) return;
    runLockRef.current = true;
    setRunMessage(null);
    setFormatFinalized(false);
    setRunActive(true);
    try {
      await generateOne(listing, design);
    } finally {
      setRunActive(false);
      runLockRef.current = false;
    }
  }

  function updateCurrentDesign<K extends keyof PostDesign>(
    key: K,
    value: PostDesign[K],
  ) {
    if (!currentDesign) return;
    setFormatFinalized(false);
    setDesigns((current) =>
      current.map((design) => {
        const update = design.listingId === currentDesign.listingId;
        const applyStyle =
          applyStyleToAll &&
          (key === "layout" || key === "theme" || key === "font");
        return update || applyStyle ? { ...design, [key]: value } : design;
      }),
    );
  }

  async function exportSlide(listing: Listing, index: number) {
    const renderer =
      index === safeSlideIndex
        ? visibleRendererRef.current
        : exportRenderersRef.current.get(listing.id);
    if (!renderer) {
      throw new Error("The generated poster preview is not ready to export.");
    }
    const png = await renderPng(renderer, currentFormat);
    await triggerDownload(png, fileName(listing, index, posterFormat));
  }

  async function downloadPosters(scope: "current" | "selected" | "all") {
    if (exporting) return;
    if (!formatFinalized) {
      setExportError("Preview and finalize a format before downloading.");
      return;
    }
    const completed = activeSlides.filter(
      ({ listing }) => creativeImages[listing.id],
    );
    const targets =
      scope === "current"
        ? completed.filter(({ listing }) => listing.id === currentListing?.id)
        : scope === "selected"
          ? completed.filter(({ listing }) => selectedPosterIds.has(listing.id))
          : completed;
    if (!targets.length) return;
    setExportError(null);
    setExportMessage(null);
    setShareMessage(null);
    setDownloadMenuOpen(false);
    setExporting(scope);
    try {
      for (const { listing } of targets) {
        const index = activeListings.findIndex((item) => item.id === listing.id);
        await exportSlide(listing, index);
      }
      setExportMessage(scope === "current"
        ? `Poster downloaded as a ${currentFormat.width} × ${currentFormat.height} ${currentFormat.label.toLowerCase()} PNG.`
        : `${targets.length} poster${targets.length === 1 ? "" : "s"} downloaded as separate ${currentFormat.width} × ${currentFormat.height} PNGs.`);
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : "The posters could not be exported.",
      );
    } finally {
      setExporting(null);
    }
  }

  async function shareCurrent() {
    if (!currentListing || !currentImage || exporting) return;
    if (!formatFinalized) {
      setExportError("Preview and finalize a format before sharing.");
      return;
    }
    setExportError(null);
    setExportMessage(null);
    setShareMessage(null);
    setExporting("share");
    try {
      const renderer = visibleRendererRef.current;
      if (!renderer) {
        throw new Error("The generated poster preview is not ready to share.");
      }
      const png = await renderPng(renderer, currentFormat);
      const blob = await fetch(png).then((response) => response.blob());
      const file = new File(
        [blob],
        fileName(currentListing, safeSlideIndex, posterFormat),
        { type: "image/png" },
      );
      if (
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        try {
          await navigator.share({
            files: [file],
            title: currentListing.name ?? "GoFloaters workspace poster",
          });
          setShareMessage("Poster shared.");
          return;
        } catch (error) {
          if (!(error instanceof DOMException && error.name === "NotAllowedError")) {
            throw error;
          }
        }
      }
      await triggerDownload(png, file.name);
      setShareMessage(
        "File sharing is not supported here; the poster was downloaded instead.",
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        setShareMessage("Sharing cancelled.");
      } else {
        setExportError(
          error instanceof Error ? error.message : "The poster could not be shared.",
        );
      }
    } finally {
      setExporting(null);
    }
  }

  async function copyAppLink() {
    setShareMessage(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareMessage(
        "App link copied. Generated posters are not included in this link.",
      );
    } catch {
      setShareMessage("Could not copy the app link. Check browser clipboard permissions.");
    }
  }

  async function copySocialCaption(platform: keyof ChannelCaptions) {
    if (!channelCaptions) return;
    try {
      await navigator.clipboard.writeText(channelCaptions[platform]);
      setShareMessage(`${platform === "instagram" ? "Instagram" : "LinkedIn"} caption copied.`);
    } catch {
      setShareMessage("Could not copy the caption. Check browser clipboard permissions.");
    }
  }

  function togglePosterSelection(listingId: string) {
    if (runLockRef.current) return;
    setSelectedPosterIds((current) => {
      const next = new Set(current);
      if (next.has(listingId)) next.delete(listingId);
      else next.add(listingId);
      return next;
    });
  }

  const toolbar = (
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onBackToReview}
          disabled={runActive}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Page 2</span>
        </button>
        <div className="flex h-10 items-center rounded-full bg-white px-3">
          <img src={brand.logo.path} alt={brand.logo.alt} className="h-7 w-auto" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">
            GoFloaters Studio
          </p>
          <p className="text-[11px] font-semibold text-slate-500">
            Nano Banana poster editor
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <div className="relative" ref={downloadMenuRef}>
          <button
            type="button"
            onClick={() => setDownloadMenuOpen((open) => !open)}
            disabled={generatedCount === 0 || Boolean(exporting)}
            aria-haspopup="menu"
            aria-expanded={downloadMenuOpen}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {exporting && exporting !== "share" ? (
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Download size={16} aria-hidden="true" />
            )}
            Download
          </button>
          {downloadMenuOpen ? (
            <div
              role="menu"
              aria-label="Download posters"
              className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => void downloadPosters("current")}
                disabled={!currentImage || !formatFinalized || Boolean(exporting)}
                className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Current poster
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void downloadPosters("selected")}
                disabled={selectedPosterCount === 0 || !formatFinalized || Boolean(exporting)}
                className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Selected posters ({selectedPosterCount})
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => void downloadPosters("all")}
                disabled={generatedCount === 0 || !formatFinalized || Boolean(exporting)}
                className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                All posters ({generatedCount})
              </button>
              <p className="px-3 pb-1 pt-2 text-[11px] text-slate-500">
                {formatFinalized
                  ? `Finalized: ${currentFormat.label} (${currentFormat.width} × ${currentFormat.height}).`
                  : "Preview a format and finalize it to enable downloads."}
              </p>
            </div>
          ) : null}
        </div>
        <button
          type="button"
          onClick={() => void shareCurrent()}
          disabled={!currentImage || !formatFinalized || Boolean(exporting)}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-300 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
        >
          {exporting === "share" ? (
            <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
          ) : (
            <Share2 size={16} aria-hidden="true" />
          )}
          Share
        </button>
        <button
          type="button"
          onClick={() => void copyAppLink()}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Link2 size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Copy app link</span>
          <span className="sm:hidden">Link</span>
        </button>
      </div>
      {shareMessage ? (
        <p role="status" className="w-full text-right text-xs font-medium text-emerald-700">
          {shareMessage}
        </p>
      ) : null}
      {exportError ? <div className="w-full"><Notice tone="error" message={exportError} /></div> : null}
    </header>
  );

  if (!generationStarted) {
    return (
      <div className="space-y-6">
        {toolbar}
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500">
              Page 3 · Nano Banana
            </p>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
              Ready to generate
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review finalized listings. One poster will be generated per checked listing.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToReview}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Page 2
          </button>
        </header>

        {capabilityError ? (
          <Notice tone="error" message={capabilityError} />
        ) : null}
        {!checkingCapabilities &&
        !capabilities.aiCreativeAvailable &&
        !capabilityError ? (
          <Notice
            tone="warning"
            message="Nano Banana is unavailable. Paid generation requires server-side configuration; no image request has been made."
          />
        ) : null}
        {selectedPhotoIssue ? (
          <Notice tone="warning" message={selectedPhotoIssue} />
        ) : null}
        {runMessage ? <Notice tone="error" message={runMessage} /> : null}

        <section className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
          <div>
            <h2 className="font-bold text-slate-900">Give your posters a GoFloaters voice</h2>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              We draft a distinct hook and short caption before generating images.
              Share a tone or campaign idea, or leave this blank for our friendly,
              locally aware style.
            </p>
          </div>
          <TextEditor
            label="Optional tone and creative brief"
            value={creativeBrief}
            maxLength={600}
            multiline
            rows={3}
            placeholder="For example: Make it warm, witty and local; celebrate having room for a small team's next big idea."
            disabled={runActive}
            onChange={setCreativeBrief}
          />
          <p className="text-xs leading-5 text-slate-500">
            One Gemini text request drafts copy for the selected listings; Nano Banana
            then makes one paid image per listing. Verified facts, prices and the logo
            remain controlled by the application.
          </p>
          {copyBusy ? (
            <p role="status" className="text-sm font-semibold text-amber-900">
              Drafting GoFloaters-style copy. No paid image requests have been made yet.
            </p>
          ) : null}
        </section>

        <div className="space-y-4">
          {listings.map((listing) => {
            const selected = selectedIds.has(listing.id);
            return (
              <article
                key={listing.id}
                className={`grid gap-4 rounded-2xl border bg-white p-4 shadow-sm transition sm:grid-cols-[32px_minmax(0,300px)_1fr] sm:items-start ${
                  selected ? "border-slate-200" : "border-slate-100 opacity-60"
                }`}
              >
                <label className="flex items-center justify-start pt-1">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => toggleListing(listing.id)}
                    disabled={runActive}
                    aria-label={`Include ${listing.name ?? "listing"} in generation`}
                    className="h-5 w-5 accent-amber-400"
                  />
                </label>

                <div
                  className="flex gap-2 overflow-x-auto pb-1"
                  aria-label={`${listing.photos.length} selected listing photographs`}
                >
                  {listing.photos.map((photo, index) => (
                    <div
                      key={`${listing.id}-${photo}`}
                      className="relative h-24 w-28 shrink-0 overflow-hidden rounded-lg bg-slate-100"
                    >
                      <img
                        src={photo}
                        alt={`Selected workspace photo ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        {index + 1}
                      </span>
                    </div>
                  ))}
                  {!listing.photos.length ? (
                    <div className="flex h-24 w-full items-center justify-center rounded-lg border border-dashed border-slate-300 text-xs text-slate-500">
                      No selected photos
                    </div>
                  ) : null}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-slate-900">
                        {listing.name ?? "Workspace name unavailable"}
                      </h2>
                      <p className="mt-0.5 text-sm text-slate-600">
                        {[listing.locality, listing.city].filter(Boolean).join(", ") ||
                          "Location unavailable"}
                      </p>
                    </div>
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-slate-800">
                      {listing.photos.length} selected photo
                      {listing.photos.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <dl className="mt-3 grid gap-x-5 gap-y-2 text-sm sm:grid-cols-2">
                    <Detail
                      label="Price"
                      value={
                        listing.price
                          ? `${listing.price}${listing.priceType ? ` ${listing.priceType}` : ""}`
                          : null
                      }
                    />
                    <Detail label="Opening hours" value={listing.openingHours} />
                    <Detail
                      label="Seats"
                      value={listing.seats === null ? null : String(listing.seats)}
                    />
                    <Detail
                      label="Amenities"
                      value={
                        listing.amenities.length
                          ? listing.amenities.join(", ")
                          : null
                      }
                    />
                  </dl>
                </div>
              </article>
            );
          })}
        </div>

        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur">
          <p className="text-sm font-semibold text-slate-700">
            {selectedListings.length} of {listings.length} listings selected
          </p>
          <button
            type="button"
            onClick={() => void generateAll()}
            disabled={
              checkingCapabilities ||
              !capabilities.aiCreativeAvailable ||
              selectedListings.length === 0 ||
              Boolean(selectedPhotoIssue) ||
              runActive
            }
            className="inline-flex items-center gap-2 rounded-lg bg-amber-300 px-5 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {checkingCapabilities || copyBusy ? (
              <LoaderCircle size={17} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={17} aria-hidden="true" />
            )}
            {copyBusy ? "Drafting copy..." : "Generate all"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {toolbar}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            Poster editor
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {generatedCount} of {activeListings.length} posters generated · edits update the preview instantly
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-slate-800">
          <Sparkles size={14} aria-hidden="true" />
          Nano Banana
        </span>
      </header>

      {runMessage ? <Notice tone="error" message={runMessage} /> : null}
      {copyMessage ? (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
        >
          {copyMessage}
        </p>
      ) : null}
      {serviceBlocked ? (
        <Notice
          tone="warning"
          message="The provider stopped this run. No further paid requests will be sent in this session."
        />
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-4">
            <h2 className="font-bold text-slate-900">Generation progress</h2>
            <ul className="mt-3 space-y-3">
              {activeListings.map((listing) => {
                const status = progress[listing.id] ?? "queued";
                return (
                  <li
                    key={listing.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                  >
                    <div className="flex items-start gap-2">
                      <StatusIcon status={status} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-800">
                          {listing.name ?? "Workspace name unavailable"}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {statusLabel(status)}
                          {status === "complete" && creativeModels[listing.id]
                            ? ` · ${creativeModels[listing.id]}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    {creativeErrors[listing.id] ? (
                      <p className="mt-2 text-xs leading-5 text-rose-700">
                        {creativeErrors[listing.id]}
                      </p>
                    ) : null}
                    {status === "not-attempted" ? (
                      <p className="mt-2 text-xs leading-5 text-amber-800">
                        Not attempted because the provider stopped the run.
                      </p>
                    ) : null}
                    {creativeErrorCodes[listing.id] ===
                    "reference_photos_too_large" ? (
                      <p className="mt-1 text-xs font-semibold text-slate-600">
                        Return to Page 2 and deselect some photos.
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          </section>

          {currentDesign && currentListing ? (
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <h2 className="font-bold text-slate-900">Editable poster overlay</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Text and style edits do not call Gemini. Regenerate this poster to
                  update its background using the selected style.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void retryListing(currentListing.id)}
                disabled={
                  runActive ||
                  serviceBlocked ||
                  ["reference_photo_required", "too_many_reference_photos", "reference_photos_too_large"].includes(
                    creativeErrorCodes[currentListing.id] ?? "",
                  )
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {runActive ? (
                  <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw size={16} aria-hidden="true" />
                )}
                {currentImage ? "Regenerate active poster" : "Retry active poster"}
              </button>
              <div className="space-y-2 rounded-xl bg-amber-50 p-3">
                <TextEditor
                  label="Tone and creative brief"
                  value={creativeBrief}
                  maxLength={600}
                  multiline
                  rows={3}
                  placeholder="Try a warm, witty, locally aware tone."
                  disabled={runActive}
                  onChange={(value) => {
                    setCreativeBrief(value);
                    setCopyMessage(null);
                  }}
                />
                <p className="text-xs leading-5 text-slate-600">
                  Used for future background regeneration. Drafting copy only changes
                  wording when you ask; it keeps your style and photo choices.
                </p>
                <button
                  type="button"
                  onClick={() => void draftCurrentCopy()}
                  disabled={runActive || copyBusy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {copyBusy ? (
                    <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles size={15} aria-hidden="true" />
                  )}
                  Draft fresh copy & captions
                </button>
              </div>
              <TextEditor
                label="Headline"
                value={currentDesign.headline}
                maxLength={100}
                disabled={runActive}
                onChange={(value) => updateCurrentDesign("headline", value)}
              />
              <TextEditor
                label="Caption"
                value={currentDesign.caption}
                maxLength={500}
                multiline
                disabled={runActive}
                onChange={(value) => updateCurrentDesign("caption", value)}
              />
              <TextEditor
                label="Call to action"
                value={currentDesign.cta}
                maxLength={48}
                disabled={runActive}
                onChange={(value) => updateCurrentDesign("cta", value)}
              />
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={applyStyleToAll}
                  onChange={(event) => setApplyStyleToAll(event.target.checked)}
                  disabled={runActive}
                  className="h-4 w-4 accent-amber-400"
                />
                Apply style changes to all posters
              </label>
              <SelectEditor
                label="Colour theme"
                value={currentDesign.theme}
                options={designThemeIds.map((id) => ({
                  value: id,
                  label: brand.themes[id].label,
                }))}
                disabled={runActive}
                onChange={(value) =>
                  updateCurrentDesign("theme", value)
                }
              />
              <SelectEditor
                label="Layout"
                value={currentDesign.layout}
                options={designLayoutIds.map((id) => ({
                  value: id,
                  label: id.replace("-", " "),
                }))}
                disabled={runActive}
                onChange={(value) =>
                  updateCurrentDesign("layout", value)
                }
              />
              <SelectEditor
                label="Font"
                value={currentDesign.font}
                options={designFontIds.map((id) => ({
                  value: id,
                  label: id,
                }))}
                disabled={runActive}
                onChange={(value) => updateCurrentDesign("font", value)}
              />
            </section>
          ) : null}
          {channelCaptions ? (
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <h2 className="font-bold text-slate-900">Carousel social captions</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Gemini drafted platform-specific captions with hashtags for the
                  selected listings. Edit them here, then copy to use when posting.
                </p>
              </div>
              <div className="space-y-2">
                <TextEditor
                  label="Instagram"
                  value={channelCaptions.instagram}
                  maxLength={2200}
                  multiline
                  rows={6}
                  disabled={runActive || Boolean(exporting)}
                  onChange={(value) =>
                    setChannelCaptions((current) =>
                      current ? { ...current, instagram: value } : current,
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => void copySocialCaption("instagram")}
                  disabled={Boolean(exporting)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Copy size={14} aria-hidden="true" />
                  Copy Instagram caption
                </button>
              </div>
              <div className="space-y-2">
                <TextEditor
                  label="LinkedIn"
                  value={channelCaptions.linkedin}
                  maxLength={2200}
                  multiline
                  rows={6}
                  disabled={runActive || Boolean(exporting)}
                  onChange={(value) =>
                    setChannelCaptions((current) =>
                      current ? { ...current, linkedin: value } : current,
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => void copySocialCaption("linkedin")}
                  disabled={Boolean(exporting)}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  <Copy size={14} aria-hidden="true" />
                  Copy LinkedIn caption
                </button>
              </div>
            </section>
          ) : null}
        </aside>

        <section className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Active poster
              </p>
              <h2 className="mt-1 font-bold text-slate-900">
                {currentListing?.name ?? "Poster preview"}
              </h2>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-slate-800">
              <Sparkles size={14} aria-hidden="true" />
              Nano Banana
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                setSlideIndex((current) =>
                  Math.max(0, Math.min(current - 1, activeSlides.length - 1)),
                )
              }
              disabled={safeSlideIndex <= 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-40"
              aria-label="Previous poster"
            >
              <ChevronLeft size={17} aria-hidden="true" />
              Previous
            </button>
            <span className="text-sm font-semibold text-slate-600">
              {activeSlides.length ? safeSlideIndex + 1 : 0} / {activeSlides.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setSlideIndex((current) =>
                  Math.min(current + 1, activeSlides.length - 1),
                )
              }
              disabled={safeSlideIndex >= activeSlides.length - 1}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-40"
              aria-label="Next poster"
            >
              Next
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>

          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Preview and finalize format</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Switch formats to preview the current poster. Finalize before
                  downloading or sharing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormatFinalized((finalized) => !finalized);
                  setExportError(null);
                }}
                disabled={!currentImage || runActive || Boolean(exporting)}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {formatFinalized ? "Change format" : "Finalize format"}
              </button>
            </div>
            <div
              role="group"
              aria-label="Poster output format"
              className="grid gap-2 sm:grid-cols-3"
            >
              {POSTER_FORMAT_IDS.map((format) => {
                const option = POSTER_FORMATS[format];
                const selected = posterFormat === format;
                return (
                  <button
                    key={format}
                    type="button"
                    aria-pressed={selected}
                    disabled={runActive || Boolean(exporting) || formatFinalized}
                    onClick={() => {
                      setPosterFormat(format);
                      setFormatFinalized(false);
                      setExportError(null);
                      setExportMessage(null);
                    }}
                    className={`rounded-lg border px-3 py-2 text-left text-xs transition disabled:cursor-not-allowed ${
                      selected
                        ? "border-amber-400 bg-amber-100 text-slate-900"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    <span className="block font-bold">{option.label}</span>
                    <span className="mt-0.5 block text-[11px] opacity-75">
                      {option.ratio} · {option.width} × {option.height}
                    </span>
                  </button>
                );
              })}
            </div>
            {formatFinalized ? (
              <p role="status" className="text-xs font-semibold text-emerald-700">
                {currentFormat.label} finalized for download and sharing.
              </p>
            ) : null}
          </section>

          <div
            ref={previewFrameRef}
            className="mx-auto w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100"
            style={{
              aspectRatio: `${currentFormat.width} / ${currentFormat.height}`,
              maxWidth: previewMaxWidth,
            }}
          >
            {currentListing && currentDesign && currentImage ? (
              <div
                className="origin-top-left"
                style={{
                  width: currentFormat.width,
                  height: currentFormat.height,
                  transform: `scale(${previewScale})`,
                }}
              >
                <PostPreview
                  ref={visibleRendererRef}
                  listing={currentListing}
                  design={currentDesign}
                  imageSource={`data:${currentImage.mimeType};base64,${currentImage.data}`}
                  format={posterFormat}
                />
              </div>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
                {currentListing &&
                progress[currentListing.id] === "generating" ? (
                  <LoaderCircle
                    size={32}
                    className="animate-spin text-slate-700"
                    aria-hidden="true"
                  />
                ) : (
                  <ImageIcon size={34} className="text-slate-400" aria-hidden="true" />
                )}
                <div>
                  <p className="font-semibold text-slate-700">
                    {currentListing &&
                    progress[currentListing.id] === "generating"
                      ? "Generating this poster…"
                      : currentListing &&
                          progress[currentListing.id] === "error"
                        ? "No generated poster is available"
                        : "Waiting for generation"}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Only a successful Nano Banana response is shown here.
                  </p>
                </div>
              </div>
            )}
          </div>

          {exportMessage ? (
            <p role="status" className="text-right text-sm font-medium text-emerald-700">
              {exportMessage}
            </p>
          ) : null}
          {runActive ? (
            <p className="flex items-center justify-end gap-2 text-xs text-slate-500">
              <LoaderCircle size={14} className="animate-spin" aria-hidden="true" />
              The selected listing snapshot is locked until this run finishes.
            </p>
          ) : null}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-bold text-slate-900">Your posters</h2>
            <p className="text-xs text-slate-500">
              Select a thumbnail to edit it. Check posters to include them in a selected download.
            </p>
          </div>
          <p className="text-xs font-semibold text-slate-600">
            {selectedPosterCount} selected and ready to download
          </p>
        </div>
        <div className="flex gap-3 overflow-x-auto pb-2">
          {activeSlides.map(({ listing, design }, index) => {
            const image = creativeImages[listing.id];
            const active = index === safeSlideIndex;
            return (
              <article
                key={listing.id}
                className={`relative w-36 shrink-0 rounded-xl border p-1.5 ${
                  active
                    ? "border-amber-400 bg-amber-50 ring-2 ring-amber-200"
                    : "border-slate-200 bg-white"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSlideIndex(index)}
                  aria-current={active ? "true" : undefined}
                  aria-label={`Edit poster ${index + 1}: ${listing.name ?? "workspace"}`}
                  className="block w-full text-left"
                >
                  <div className="relative h-[132px] w-[132px] overflow-hidden rounded-lg bg-slate-100">
                    {design && image ? (
                      <div
                        className="origin-top-left"
                        style={{
                          width: 1080,
                          height: 1080,
                          transform: "scale(0.1222222)",
                        }}
                      >
                        <PostPreview
                          listing={listing}
                          design={design}
                          imageSource={`data:${image.mimeType};base64,${image.data}`}
                          format="square"
                        />
                      </div>
                    ) : (
                      <div className="flex h-full flex-col items-center justify-center gap-2 px-2 text-center text-xs font-semibold text-slate-500">
                        {progress[listing.id] === "generating" ? (
                          <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <ImageIcon size={18} aria-hidden="true" />
                        )}
                        {statusLabel(progress[listing.id] ?? "queued")}
                      </div>
                    )}
                  </div>
                  <p className="mt-2 truncate px-1 text-xs font-bold text-slate-800">
                    {listing.name ?? `Poster ${index + 1}`}
                  </p>
                </button>
                <label className="absolute right-2 top-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-white bg-white/95 shadow">
                  <input
                    type="checkbox"
                    checked={selectedPosterIds.has(listing.id)}
                    onChange={() => togglePosterSelection(listing.id)}
                    disabled={runActive}
                    aria-label={`Select ${listing.name ?? "poster"} for download`}
                    className="h-4 w-4 accent-amber-400"
                  />
                </label>
              </article>
            );
          })}
        </div>
      </section>

      <div className="pointer-events-none fixed -left-[1200px] top-0 opacity-0">
        {activeSlides.map(({ listing, design }) => {
          const image = creativeImages[listing.id];
          return design && image ? (
            <div
              key={listing.id}
              ref={(node) => {
                if (node) exportRenderersRef.current.set(listing.id, node);
                else exportRenderersRef.current.delete(listing.id);
              }}
            >
              <PostPreview
                listing={listing}
                design={design}
                imageSource={`data:${image.mimeType};base64,${image.data}`}
                format={posterFormat}
              />
            </div>
          ) : null;
        })}
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 break-words text-slate-700">
        {value ?? "Unavailable"}
      </dd>
    </div>
  );
}

function StatusIcon({ status }: { status: CreativeStatus }) {
  if (status === "generating") {
    return (
      <LoaderCircle
        size={16}
        className="mt-0.5 shrink-0 animate-spin text-slate-600"
        aria-label="Generating"
      />
    );
  }
  if (status === "complete") {
    return (
      <Check
        size={16}
        className="mt-0.5 shrink-0 text-emerald-700"
        aria-label="Complete"
      />
    );
  }
  if (status === "error" || status === "not-attempted") {
    return (
      <AlertCircle
        size={16}
        className="mt-0.5 shrink-0 text-rose-600"
        aria-label="Generation issue"
      />
    );
  }
  return (
    <span
      className="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-slate-300"
      aria-label="Queued"
    />
  );
}

function statusLabel(status: CreativeStatus): string {
  switch (status) {
    case "queued":
      return "Queued";
    case "generating":
      return "Generating";
    case "complete":
      return "Poster generated";
    case "error":
      return "Generation failed";
    case "not-attempted":
      return "Not attempted";
  }
}

function Notice({
  tone,
  message,
}: {
  tone: "error" | "warning";
  message: string;
}) {
  const color =
    tone === "error"
      ? "border-rose-200 bg-rose-50 text-rose-800"
      : "border-amber-200 bg-amber-50 text-amber-900";
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm leading-6 ${color}`} role="alert">
      {message}
    </div>
  );
}

function TextEditor({
  label,
  value,
  maxLength,
  multiline = false,
  rows = 4,
  placeholder,
  disabled = false,
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}) {
  const Component = multiline ? "textarea" : "input";
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1.5 flex items-center justify-between">
        {label}
        <span className="font-normal text-slate-400">
          {value.length}/{maxLength}
        </span>
      </span>
      <Component
        value={value}
        maxLength={maxLength}
        rows={multiline ? rows : undefined}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="w-full resize-y rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-slate-500 disabled:bg-slate-50 disabled:text-slate-500"
      />
    </label>
  );
}

function SelectEditor<T extends string>({
  label,
  value,
  options,
  disabled = false,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-700">
      <span className="inline-flex items-center gap-1.5">
        <Palette size={14} aria-hidden="true" />
        {label}
      </span>
      <select
        value={value}
        disabled={disabled}
        onChange={(event) => {
          const option = options.find(
            (item) => item.value === event.target.value,
          );
          if (option) onChange(option.value);
        }}
        className="max-w-[58%] rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium capitalize text-slate-800 disabled:bg-slate-50 disabled:text-slate-500"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="capitalize">
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

async function renderPng(
  node: HTMLDivElement,
  dimensions: { width: number; height: number },
): Promise<string> {
  await waitForAssets(node);
  const png = await toPng(node, {
    width: dimensions.width,
    height: dimensions.height,
    canvasWidth: dimensions.width,
    canvasHeight: dimensions.height,
    pixelRatio: 1,
    cacheBust: true,
    style: {
      transform: "none",
      transformOrigin: "top left",
    },
  });
  const header = atob(png.slice(png.indexOf(",") + 1, png.indexOf(",") + 45));
  const bytes = Uint8Array.from(header, (character) => character.charCodeAt(0));
  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!signature.every((byte, index) => bytes[index] === byte)) {
    throw new Error("The renderer did not produce a valid PNG.");
  }
  const pngDimensions = new DataView(bytes.buffer);
  if (
    pngDimensions.getUint32(16) !== dimensions.width ||
    pngDimensions.getUint32(20) !== dimensions.height
  ) {
    throw new Error(
      `The exported image is not exactly ${dimensions.width} × ${dimensions.height} pixels.`,
    );
  }
  return png;
}

async function waitForAssets(node: HTMLElement): Promise<void> {
  await document.fonts.ready;
  const images = Array.from(node.querySelectorAll("img"));
  await Promise.all(
    images.map(async (image) => {
      if (!image.complete) {
        await new Promise<void>((resolve, reject) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener(
            "error",
            () =>
              reject(
                new Error(
                  "A post image failed to load; check the logo or selected photograph.",
                ),
              ),
            { once: true },
          );
        });
      }
      if (image.naturalWidth === 0) {
        throw new Error(
          "A post image failed to load; check the logo or selected photograph.",
        );
      }
      if (typeof image.decode === "function") await image.decode();
    }),
  );
}

async function triggerDownload(dataUrl: string, filename: string): Promise<void> {
  const blob = await fetch(dataUrl).then((response) => response.blob());
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000);
}

function fileName(
  listing: Listing,
  slideIndex: number,
  format: PosterFormatId,
): string {
  const slug = listing.id.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  return `gofloaters-${slug}-slide-${String(slideIndex + 1).padStart(2, "0")}-${format}.png`;
}
