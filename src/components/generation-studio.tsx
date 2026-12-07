"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toPng } from "html-to-image";
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image as ImageIcon,
  LoaderCircle,
  Palette,
  RefreshCw,
  Sparkles,
  WandSparkles,
} from "lucide-react";
import { brand, designFontIds, designLayoutIds, designThemeIds } from "@/lib/brand";
import { createManualDesign } from "@/lib/generation/manual";
import type { Listing } from "@/types/listing";
import type {
  AICreativeResponse,
  GenerateErrorResponse,
  GenerationMode,
  PostDesign,
  SmartDesignResponse,
} from "@/types/generation";
import { PostPreview } from "@/components/post-preview";

interface GenerationStudioProps {
  listings: Listing[];
  listingPanel: ReactNode;
  mode: GenerationMode;
  onModeChange: (mode: GenerationMode) => void;
}

type DesignOrigin = "smart-design" | "manual-template";

interface Capabilities {
  smartDesignAvailable: boolean;
  aiCreativeAvailable: boolean;
}

interface Slide {
  listing: Listing;
  design?: PostDesign;
}

const INITIAL_CAPABILITIES: Capabilities = {
  smartDesignAvailable: false,
  aiCreativeAvailable: false,
};

export function GenerationStudio({
  listings,
  listingPanel,
  mode,
  onModeChange,
}: GenerationStudioProps) {
  const [designs, setDesigns] = useState<PostDesign[]>([]);
  const editedFieldsRef = useRef<Record<string, Partial<PostDesign>>>({});
  const editedChannelCaptionsRef = useRef<
    Partial<SmartDesignResponse["channelCaptions"]>
  >({});
  const [channelCaptions, setChannelCaptions] =
    useState<SmartDesignResponse["channelCaptions"] | null>(null);
  const [preferences, setPreferences] = useState("");
  const [capabilities, setCapabilities] = useState(INITIAL_CAPABILITIES);
  const [checkingCapabilities, setCheckingCapabilities] = useState(true);
  const [capabilityError, setCapabilityError] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [applyStyleToAll, setApplyStyleToAll] = useState(true);
  const [replaceEdits, setReplaceEdits] = useState(false);
  const [designOrigins, setDesignOrigins] = useState<Record<string, DesignOrigin>>({});
  const [smartLoading, setSmartLoading] = useState(false);
  const [smartError, setSmartError] = useState<string | null>(null);
  const [smartFallback, setSmartFallback] = useState(false);
  const [creativeImages, setCreativeImages] = useState<
    Record<string, AICreativeResponse["image"]>
  >({});
  const [creativeModels, setCreativeModels] = useState<Record<string, string>>({});
  const [creativePhotoIndexes, setCreativePhotoIndexes] = useState<Record<string, number>>({});
  const [creativeLoading, setCreativeLoading] = useState<string | null>(null);
  const [creativeErrors, setCreativeErrors] = useState<Record<string, string>>({});
  const [photoSources, setPhotoSources] = useState<Record<string, string>>({});
  const photoSourcesRef = useRef(new Map<string, string>());
  const photoRequestsRef = useRef(new Map<string, Promise<string>>());
  const [photoErrors, setPhotoErrors] = useState<Record<string, string>>({});
  const [photoLoadingKey, setPhotoLoadingKey] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"current" | "all" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [copyMessage, setCopyMessage] = useState<string | null>(null);
  const [captionError, setCaptionError] = useState<string | null>(null);
  const [previewScale, setPreviewScale] = useState(0.5);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const visibleRendererRef = useRef<HTMLDivElement>(null);
  const exportRenderersRef = useRef(new Map<string, HTMLDivElement>());

  const slides: Slide[] = useMemo(
    () =>
      listings.map((listing) => ({
        listing,
        design: designs.find((design) => design.listingId === listing.id),
      })),
    [designs, listings],
  );
  const safeSlideIndex = Math.min(slideIndex, Math.max(0, slides.length - 1));
  const visibleSlide = slides[safeSlideIndex];
  const currentListing = visibleSlide?.listing;
  const currentDesign = visibleSlide?.design;
  const hasCurrentDesign = Boolean(currentDesign);
  const currentCreativeImage =
    currentListing &&
    currentDesign &&
    creativePhotoIndexes[currentListing.id] === currentDesign.selectedPhotoIndex
      ? creativeImages[currentListing.id]
      : undefined;
  const currentPhotoKey =
    currentListing && currentDesign
      ? getPhotoKey(currentListing.id, currentDesign.selectedPhotoIndex)
      : "";
  const currentImageSource = currentCreativeImage
    ? `data:${currentCreativeImage.mimeType};base64,${currentCreativeImage.data}`
    : photoSources[currentPhotoKey];

  useEffect(() => {
    let active = true;
    fetch("/api/generate")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not check generation availability.");
        return (await response.json()) as Capabilities;
      })
      .then((result) => {
        if (!active) return;
        setCapabilities(result);
        setCapabilityError(null);
      })
      .catch(() => {
        if (!active) return;
        setCapabilities(INITIAL_CAPABILITIES);
        setCapabilityError("Generation availability could not be checked. Smart Design is unavailable.");
      })
      .finally(() => {
        if (active) setCheckingCapabilities(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const frame = previewFrameRef.current;
    if (!frame) return;
    const resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setPreviewScale(Math.min(width / 1080, 1));
    });
    resizeObserver.observe(frame);
    return () => resizeObserver.disconnect();
  }, [hasCurrentDesign]);

  const loadPhoto = useCallback(
    async (listing: Listing, photoIndex: number): Promise<string> => {
      if (photoIndex < 0 || photoIndex >= listing.photos.length) {
        throw new Error("Select an available listing photograph first.");
      }
      const key = getPhotoKey(listing.id, photoIndex);
      const cached = photoSourcesRef.current.get(key);
      if (cached) return cached;
      const pending = photoRequestsRef.current.get(key);
      if (pending) return pending;

      const request = (async () => {
        const response = await fetch("/api/image", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            listing: {
              id: listing.id,
              sourceUrl: listing.sourceUrl,
              photos: listing.photos,
            },
            photoIndex,
          }),
        });
        const body = (await response.json()) as {
          data?: string;
          mimeType?: string;
          error?: { message?: string };
        };
        if (!response.ok || !body.data || !body.mimeType) {
          throw new Error(body.error?.message ?? "Could not load this listing photograph.");
        }
        const source = `data:${body.mimeType};base64,${body.data}`;
        photoSourcesRef.current.set(key, source);
        setPhotoSources((current) => ({ ...current, [key]: source }));
        setPhotoErrors((current) => {
          if (!current[key]) return current;
          const next = { ...current };
          delete next[key];
          return next;
        });
        return source;
      })();
      photoRequestsRef.current.set(key, request);
      try {
        return await request;
      } finally {
        photoRequestsRef.current.delete(key);
      }
    },
    [],
  );

  useEffect(() => {
    if (
      !currentListing ||
      !currentDesign ||
      currentDesign.selectedPhotoIndex < 0 ||
      currentCreativeImage ||
      photoSourcesRef.current.has(currentPhotoKey)
    ) {
      return;
    }
    setPhotoLoadingKey(currentPhotoKey);
    void loadPhoto(currentListing, currentDesign.selectedPhotoIndex)
      .catch((error: unknown) => {
        setPhotoErrors((current) => ({
          ...current,
          [currentPhotoKey]:
            error instanceof Error
              ? error.message
              : "Could not load this listing photograph.",
        }));
      })
      .finally(() => {
        setPhotoLoadingKey((current) =>
          current === currentPhotoKey ? null : current,
        );
      });
  }, [
    currentCreativeImage,
    currentDesign,
    currentListing,
    currentPhotoKey,
    loadPhoto,
  ]);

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

  function updateCurrentDesign<K extends keyof PostDesign>(
    field: K,
    value: PostDesign[K],
  ) {
    if (!currentListing) return;
    const isSharedStyle = field === "theme" || field === "font" || field === "layout";
    const targetIds =
      isSharedStyle && applyStyleToAll
        ? listings.map((listing) => listing.id)
        : [currentListing.id];
    targetIds.forEach((listingId) => updateDesign(listingId, field, value));
  }

  function startManualTemplate() {
    if (!listings.length) return;
    if (replaceEdits) editedFieldsRef.current = {};
    const generated = listings.map((listing, index) => {
      const template = createManualDesign(listing, index);
      return {
        ...template,
        ...(replaceEdits ? {} : editedFieldsRef.current[listing.id]),
      };
    });
    setDesigns(generated);
    setDesignOrigins(
      Object.fromEntries(listings.map((listing) => [listing.id, "manual-template"])),
    );
    setChannelCaptions(null);
    setSmartError(null);
    setSmartFallback(false);
  }

  async function generateSmartDesign(target: "all" | "current") {
    if (!capabilities.smartDesignAvailable) {
      setSmartError("Smart Design is unavailable. Use the clearly labelled manual template.");
      setSmartFallback(true);
      return;
    }
    if (listings.length < 3 || listings.length > 4) {
      setSmartError("Smart Design needs at least three successfully extracted listings.");
      setSmartFallback(true);
      return;
    }
    if (
      listings.some(
        (listing) =>
          listing.price !== null &&
          !/^₹(?:\d{1,3}(?:,\d{3})*|\d+)(?:\.\d+)?$/.test(listing.price),
      )
    ) {
      setSmartError("Correct each price to a rupee amount such as ₹24,000, or clear the price field.");
      setSmartFallback(false);
      return;
    }

    setSmartLoading(true);
    setSmartError(null);
    setSmartFallback(false);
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
        | SmartDesignResponse
        | GenerateErrorResponse;
      if (!response.ok || "error" in body || !("designs" in body)) {
        const failure = body as GenerateErrorResponse;
        setSmartError(
          "error" in failure
            ? failure.error.message
            : "Smart Design returned an unexpected response.",
        );
        setSmartFallback(failure.fallbackAvailable?.mode === "manual-template");
        return;
      }

      const targetId = currentListing?.id;
      const responseDesigns =
        target === "current" && targetId
          ? body.designs.filter((design) => design.listingId === targetId)
          : body.designs;
      if (!responseDesigns.length) {
        setSmartError("No design was returned for the selected slide. Existing edits were kept.");
        return;
      }
      const replacedIds = new Set(responseDesigns.map((design) => design.listingId));
      const edited = responseDesigns.map((design) => {
        if (replaceEdits) delete editedFieldsRef.current[design.listingId];
        return {
          ...design,
          ...(replaceEdits ? {} : editedFieldsRef.current[design.listingId]),
        };
      });
      const nextDesigns = [
        ...designs.filter((design) => !replacedIds.has(design.listingId)),
        ...edited,
      ];
      setDesigns(
        listings.flatMap((listing) => {
          const design = nextDesigns.find((entry) => entry.listingId === listing.id);
          return design ? [design] : [];
        }),
      );
      setDesignOrigins((current) => ({
        ...current,
        ...Object.fromEntries(
          responseDesigns.map((design) => [design.listingId, "smart-design"]),
        ),
      }));
      if (target === "all") {
        if (replaceEdits) editedChannelCaptionsRef.current = {};
        setChannelCaptions({
          ...body.channelCaptions,
          ...(replaceEdits ? {} : editedChannelCaptionsRef.current),
        });
      }
    } catch {
      setSmartError("Could not reach the generation API. Existing slides and edits were kept.");
      setSmartFallback(true);
    } finally {
      setSmartLoading(false);
    }
  }

  async function generateCreative() {
    if (!currentListing || !currentDesign || !capabilities.aiCreativeAvailable) return;
    setCreativeLoading(currentListing.id);
    setCreativeErrors((current) => {
      const next = { ...current };
      delete next[currentListing.id];
      return next;
    });
    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          mode: "ai-creative",
          listing: currentListing,
          design: currentDesign,
        }),
      });
      const body = (await response.json()) as
        | AICreativeResponse
        | GenerateErrorResponse;
      if (!response.ok || "error" in body || !("image" in body)) {
        const failure = body as GenerateErrorResponse;
        setCreativeErrors((current) => ({
          ...current,
          [currentListing.id]:
            "error" in failure
              ? failure.error.message
              : "AI Creative returned an unexpected response.",
        }));
        return;
      }
      setCreativeImages((current) => ({
        ...current,
        [currentListing.id]: body.image,
      }));
      setCreativeModels((current) => ({
        ...current,
        [currentListing.id]: body.model,
      }));
      setCreativePhotoIndexes((current) => ({
        ...current,
        [currentListing.id]: currentDesign.selectedPhotoIndex,
      }));
    } catch {
      setCreativeErrors((current) => ({
        ...current,
        [currentListing.id]: "Could not reach the AI Creative API. Existing artwork was kept.",
      }));
    } finally {
      setCreativeLoading(null);
    }
  }

  function editCaption(
    channel: keyof SmartDesignResponse["channelCaptions"],
    value: string,
  ) {
    if (!channelCaptions) return;
    if (channel === "instagram" && value.length > 2200) return;
    if (channel === "linkedin" && value.length > 2200) return;
    editedChannelCaptionsRef.current = {
      ...editedChannelCaptionsRef.current,
      [channel]: value,
    };
    setChannelCaptions({ ...channelCaptions, [channel]: value });
  }

  async function copyCaption(channel: "instagram" | "linkedin") {
    const caption = channelCaptions?.[channel];
    if (!caption) return;
    try {
      await navigator.clipboard.writeText(caption);
      setCopyMessage(`${channel === "instagram" ? "Instagram" : "LinkedIn"} caption copied.`);
      window.setTimeout(() => setCopyMessage(null), 2200);
    } catch {
      setCaptionError("Clipboard access is unavailable in this browser.");
    }
  }

  async function exportCurrentSlide() {
    if (!currentListing || !currentDesign) return;
    setExporting("current");
    setExportError(null);
    setExportMessage(null);
    try {
      if (!currentCreativeImage && currentDesign.selectedPhotoIndex >= 0) {
        await loadPhoto(currentListing, currentDesign.selectedPhotoIndex);
        await waitForRender();
      }
      const node = visibleRendererRef.current;
      if (!node) throw new Error("The post preview is not ready to export.");
      const png = await renderPng(node);
      await triggerDownload(png, fileName(currentListing, safeSlideIndex));
      setExportMessage("PNG prepared at exactly 1080 × 1080 pixels.");
    } catch (error) {
      setExportError(
        error instanceof Error ? error.message : "Could not export this slide.",
      );
    } finally {
      setExporting(null);
    }
  }

  async function exportAllSlides() {
    const exportable = slides.filter(
      (slide): slide is Slide & { design: PostDesign } => Boolean(slide.design),
    );
    if (!exportable.length) return;
    setExporting("all");
    setExportError(null);
    setExportMessage(null);
    try {
      await mapWithConcurrency(exportable, 2, async ({ listing, design }) => {
        if (
          (creativeImages[listing.id] &&
            creativePhotoIndexes[listing.id] === design.selectedPhotoIndex) ||
          design.selectedPhotoIndex < 0
        ) return;
        await loadPhoto(listing, design.selectedPhotoIndex);
      });
      await waitForRender();

      for (let index = 0; index < exportable.length; index += 1) {
        const { listing } = exportable[index];
        const node = exportRenderersRef.current.get(listing.id);
        if (!node) throw new Error(`Slide ${index + 1} is not ready to export.`);
        const png = await renderPng(node);
        const slideNumber = slides.findIndex(
          (slide) => slide.listing.id === listing.id,
        );
        await triggerDownload(png, fileName(listing, slideNumber));
        if (index < exportable.length - 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 180));
        }
        setExportMessage(
          `Prepared ${exportable.length} separate PNGs at exactly 1080 × 1080 pixels.`,
        );
      }
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : "Could not export all slides. Previously downloaded files are kept.",
      );
    } finally {
      setExporting(null);
    }
  }

  const smartIsReady =
    capabilities.smartDesignAvailable && listings.length >= 3 && listings.length <= 4;
  const currentOrigin = currentListing
    ? designOrigins[currentListing.id] ?? "manual-template"
    : "manual-template";
  const currentPhotoError = photoErrors[currentPhotoKey];
  const currentPhotoLoading =
    photoLoadingKey === currentPhotoKey && !currentCreativeImage;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(350px,430px)_minmax(0,1fr)] xl:gap-6">
      <aside className="space-y-5">
        {listingPanel}

        <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" style={{ borderColor: brand.ui.border }}>
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: brand.ui.teal }}>
                Step 03
              </p>
              <h2 className="text-lg font-bold" style={{ color: brand.ui.navy }}>
                Design your carousel
              </h2>
              <p className="mt-1 text-sm leading-5 text-slate-500">
                Choose how posts are made. Smart Design is the free default.
              </p>
            </div>
            <span className="rounded-xl p-2.5" style={{ background: "#FFF6DF", color: brand.ui.navy }}>
              <WandSparkles size={19} aria-hidden="true" />
            </span>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onModeChange("smart-design")}
              aria-pressed={mode === "smart-design"}
              className="w-full rounded-xl border p-3 text-left transition"
              style={{
                borderColor: mode === "smart-design" ? brand.ui.teal : brand.ui.border,
                background: mode === "smart-design" ? "#F0FAFB" : "white",
              }}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <Sparkles size={16} style={{ color: brand.ui.teal }} /> Smart Design
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                  FREE
                </span>
              </span>
              <span className="mt-1 block pl-6 text-xs leading-5 text-slate-500">
                Gemini creates editable copy and layout directions using your verified photos.
              </span>
            </button>
            <button
              type="button"
              onClick={() => capabilities.aiCreativeAvailable && onModeChange("ai-creative")}
              disabled={!capabilities.aiCreativeAvailable}
              aria-pressed={mode === "ai-creative"}
              className="w-full rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-65"
              style={{
                borderColor: mode === "ai-creative" ? brand.ui.teal : brand.ui.border,
                background: mode === "ai-creative" ? "#F0FAFB" : "white",
              }}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <Palette size={16} style={{ color: brand.ui.teal }} /> AI Creative
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-800">
                  PAID · OPTIONAL
                </span>
              </span>
              <span className="mt-1 block pl-6 text-xs leading-5 text-slate-500">
                Nano Banana generates a visual background for one slide at a time.
                {checkingCapabilities
                  ? " Checking server availability…"
                  : capabilities.aiCreativeAvailable
                    ? " Available when you explicitly request it."
                    : " Unavailable on this server; no paid request will be made."}
              </span>
            </button>
          </div>
          {capabilityError ? (
            <p className="mt-3 text-xs text-amber-800" role="status">{capabilityError}</p>
          ) : null}

          <label className="mt-4 block text-xs font-semibold text-slate-700">
            Optional creative direction
            <textarea
              value={preferences}
              maxLength={600}
              rows={2}
              onChange={(event) => setPreferences(event.target.value)}
              placeholder="For example: highlight the neighborhood and keep the tone calm."
              className="mt-1.5 w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-normal text-slate-800 outline-none focus:border-sky-600"
            />
            <span className="mt-1 block text-right text-[10px] font-normal text-slate-400">
              {preferences.length}/600
            </span>
          </label>

          <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs leading-5 text-slate-600">
            <input
              type="checkbox"
              checked={replaceEdits}
              onChange={(event) => setReplaceEdits(event.target.checked)}
              className="mt-1 accent-slate-900"
            />
            Replace my manual edits when regenerating
          </label>

          <div className="mt-4 grid gap-2">
            {mode === "smart-design" ? (
              <>
                <button
                  type="button"
                  onClick={() => void generateSmartDesign("all")}
                  disabled={smartLoading || !smartIsReady}
                  className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 transition hover:brightness-95 disabled:opacity-50"
                  style={{ background: brand.colors.primary }}
                >
                  {smartLoading ? (
                    <><LoaderCircle className="animate-spin" size={17} /> Generating carousel</>
                  ) : designs.length ? (
                    <><RefreshCw size={16} /> Generate / regenerate all slides</>
                  ) : (
                    <><Sparkles size={16} /> Generate Smart Design</>
                  )}
                </button>
                {currentDesign ? (
                  <button
                    type="button"
                    onClick={() => void generateSmartDesign("current")}
                    disabled={smartLoading || !smartIsReady}
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw size={15} /> Regenerate this slide with Smart Design
                  </button>
                ) : null}
              </>
            ) : (
              <button
                type="button"
                onClick={() => void generateCreative()}
                disabled={
                  !currentDesign ||
                  !capabilities.aiCreativeAvailable ||
                  creativeLoading !== null
                }
                className="flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-50"
                style={{ background: brand.colors.primary }}
              >
                {creativeLoading === currentListing?.id ? (
                  <><LoaderCircle className="animate-spin" size={17} /> Creating paid visual</>
                ) : currentCreativeImage ? (
                  <><RefreshCw size={16} /> Retry AI Creative for this slide</>
                ) : (
                  <><WandSparkles size={16} /> Generate AI Creative for this slide</>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={startManualTemplate}
              disabled={!listings.length}
              className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              Use manual template (not AI-generated)
            </button>
          </div>

          {listings.length < 3 && mode === "smart-design" ? (
            <p className="mt-2 text-xs text-slate-500">
              Smart Design needs 3 successful listings. Current: {listings.length}.
            </p>
          ) : null}
          {!capabilities.smartDesignAvailable && mode === "smart-design" && !checkingCapabilities ? (
            <p className="mt-2 text-xs text-amber-800">
              Gemini is not configured on this server. Use the manual template instead.
            </p>
          ) : null}
          {smartError ? (
            <div className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 shrink-0" size={16} />
                <span>{smartError}</span>
              </div>
              {smartFallback ? (
                <button
                  type="button"
                  onClick={startManualTemplate}
                  className="mt-2 text-xs font-bold underline underline-offset-2"
                >
                  Use manual template — not AI-generated
                </button>
              ) : null}
            </div>
          ) : null}
          {currentListing && creativeErrors[currentListing.id] ? (
            <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800" role="alert">
              {creativeErrors[currentListing.id]}
            </p>
          ) : null}
        </section>

        {currentListing && currentDesign ? (
          <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" style={{ borderColor: brand.ui.border }}>
            <div className="mb-4">
              <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: brand.ui.teal }}>
                Step 04
              </p>
              <h2 className="text-lg font-bold" style={{ color: brand.ui.navy }}>
                Customize this slide
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Changes update the preview immediately. Style presets can apply to the whole carousel.
              </p>
            </div>

            <div className="space-y-3">
              <TextEditor
                label="Headline"
                value={currentDesign.headline}
                maxLength={100}
                onChange={(value) => updateCurrentDesign("headline", value)}
              />
              <TextEditor
                label="Caption"
                value={currentDesign.caption}
                maxLength={500}
                multiline
                onChange={(value) => updateCurrentDesign("caption", value)}
              />
              <TextEditor
                label="Call to action"
                value={currentDesign.cta}
                maxLength={80}
                onChange={(value) => updateCurrentDesign("cta", value)}
              />

              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-bold text-slate-700">Layout</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {designLayoutIds.map((layout) => (
                    <button
                      key={layout}
                      type="button"
                      onClick={() => updateCurrentDesign("layout", layout)}
                      aria-pressed={currentDesign.layout === layout}
                      className="min-h-12 rounded-lg border px-1.5 py-2 text-[10px] font-semibold capitalize leading-4"
                      style={{
                        borderColor: currentDesign.layout === layout ? brand.ui.teal : brand.ui.border,
                        color: currentDesign.layout === layout ? brand.ui.navy : "#64748B",
                        background: currentDesign.layout === layout ? "#F0FAFB" : "white",
                      }}
                    >
                      {layout.replace("-", " ")}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-slate-700">Brand colour</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {designThemeIds.map((themeId) => {
                    const theme = brand.themes[themeId];
                    return (
                      <button
                        key={themeId}
                        type="button"
                        onClick={() => updateCurrentDesign("theme", themeId)}
                        aria-pressed={currentDesign.theme === themeId}
                        className="flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold"
                        style={{
                          borderColor: currentDesign.theme === themeId ? brand.ui.teal : brand.ui.border,
                          background: theme.background,
                          color: theme.foreground,
                        }}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-black/10"
                          style={{ background: theme.accent }}
                        />
                        {theme.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-slate-700">Typography</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {designFontIds.map((font) => (
                    <button
                      key={font}
                      type="button"
                      onClick={() => updateCurrentDesign("font", font)}
                      aria-pressed={currentDesign.font === font}
                      className="rounded-lg border px-3 py-2 text-sm"
                      style={{
                        borderColor: currentDesign.font === font ? brand.ui.teal : brand.ui.border,
                        fontFamily: font === "Inter" ? "var(--font-inter), Inter, sans-serif" : "var(--font-dm-sans), DM Sans, sans-serif",
                        fontWeight: currentDesign.font === font ? 700 : 500,
                      }}
                    >
                      {font}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs leading-5 text-slate-600">
                <input
                  type="checkbox"
                  checked={applyStyleToAll}
                  onChange={(event) => setApplyStyleToAll(event.target.checked)}
                  className="mt-1 accent-slate-900"
                />
                Apply layout, colour and font changes to all slides
              </label>

              <div className="border-t border-slate-100 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-700">Choose a photograph</p>
                  <span className="text-[10px] text-slate-400">
                    {currentListing.photos.length} available
                  </span>
                </div>
                {currentListing.photos.length ? (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {currentListing.photos.map((photo, photoIndex) => (
                      <button
                        key={`${currentListing.id}-select-${photoIndex}`}
                        type="button"
                        onClick={() => updateCurrentDesign("selectedPhotoIndex", photoIndex)}
                        aria-label={`Use workspace photograph ${photoIndex + 1}`}
                        aria-pressed={currentDesign.selectedPhotoIndex === photoIndex}
                        className="relative h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2"
                        style={{
                          borderColor:
                            currentDesign.selectedPhotoIndex === photoIndex
                              ? brand.ui.teal
                              : "transparent",
                        }}
                      >
                        <img
                          src={photo}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                        {currentDesign.selectedPhotoIndex === photoIndex ? (
                          <span className="absolute right-1 top-1 rounded-full bg-white p-0.5 text-emerald-700">
                            <Check size={12} aria-hidden="true" />
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                    No extracted photographs. The post will not include an invented image.
                  </p>
                )}
              </div>
              <p className="text-[11px] text-slate-500">
                Hashtags: {currentDesign.hashtags.join(" ") || "none"}
              </p>
            </div>
          </section>
        ) : null}

        {channelCaptions ? (
          <section className="rounded-2xl border bg-white p-4 shadow-sm sm:p-5" style={{ borderColor: brand.ui.border }}>
            <h2 className="mb-3 text-sm font-bold" style={{ color: brand.ui.navy }}>
              Platform captions
            </h2>
            {(["instagram", "linkedin"] as const).map((channel) => (
              <label key={channel} className="mb-3 block text-xs font-semibold capitalize text-slate-700 last:mb-0">
                <span className="mb-1 flex items-center justify-between">
                  {channel}
                  <button
                    type="button"
                    onClick={() => void copyCaption(channel)}
                    className="inline-flex items-center gap-1 font-semibold text-sky-800 hover:underline"
                  >
                    <Copy size={12} /> Copy
                  </button>
                </span>
                <textarea
                  value={channelCaptions[channel]}
                  maxLength={2200}
                  rows={4}
                  onChange={(event) => editCaption(channel, event.target.value)}
                  className="w-full resize-y rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-normal text-slate-800 outline-none focus:border-sky-600"
                />
              </label>
            ))}
            {copyMessage ? <p className="mt-2 text-xs text-emerald-700" role="status">{copyMessage}</p> : null}
            {captionError ? <p className="mt-2 text-xs text-red-700" role="alert">{captionError}</p> : null}
          </section>
        ) : null}
      </aside>

      <section className="min-w-0" aria-label="Social post preview and export">
        <section className="overflow-hidden rounded-2xl border bg-white shadow-sm" style={{ borderColor: brand.ui.border }}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-4 sm:px-6" style={{ borderColor: brand.ui.border }}>
            <div>
              <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: brand.ui.teal }}>
                Live canvas
              </p>
              <h2 className="text-lg font-bold" style={{ color: brand.ui.navy }}>
                Social post preview
              </h2>
            </div>
            {currentListing && currentDesign ? (
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-3 py-1.5 text-xs font-bold"
                  style={{
                    background:
                      currentCreativeImage
                        ? "#F1EAFE"
                        : currentOrigin === "smart-design"
                          ? "#E9F7EF"
                          : "#F1F5F9",
                    color:
                      currentCreativeImage
                        ? "#6B36A8"
                        : currentOrigin === "smart-design"
                          ? "#187349"
                          : "#475569",
                  }}
                >
                  {currentCreativeImage
                    ? `AI Creative · ${creativeModels[currentListing.id] ?? "Nano Banana"}`
                    : currentOrigin === "smart-design"
                      ? "Smart Design · Gemini"
                      : "Manual template · not AI-generated"}
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                  {safeSlideIndex + 1} / {slides.length}
                </span>
              </div>
            ) : null}
          </div>

          {currentListing && currentDesign ? (
            <div className="p-3 sm:p-6 lg:p-8">
              <div className="mx-auto w-full max-w-[650px]">
                <div
                  ref={previewFrameRef}
                  className="relative mx-auto aspect-square w-full overflow-hidden rounded-lg bg-slate-50 shadow-[0_12px_42px_rgba(16,24,45,.13)]"
                  aria-label="1080 by 1080 post preview"
                >
                  <div
                    className="absolute left-0 top-0 origin-top-left"
                    style={{
                      width: 1080,
                      height: 1080,
                      transform: `scale(${previewScale})`,
                    }}
                  >
                    <PostPreview
                      ref={visibleRendererRef}
                      listing={currentListing}
                      design={currentDesign}
                      imageSource={currentImageSource}
                    />
                  </div>
                  {currentPhotoLoading ? (
                    <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-sm font-semibold text-slate-700">
                      <span className="flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow">
                        <LoaderCircle className="animate-spin" size={16} /> Loading verified photograph
                      </span>
                    </div>
                  ) : null}
                </div>
                {currentPhotoError && !currentCreativeImage ? (
                  <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900" role="alert">
                    <AlertCircle size={15} className="mt-0.5 shrink-0" /> {currentPhotoError}
                  </p>
                ) : null}
                {exportError ? (
                  <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-xs text-red-800" role="alert">
                    <AlertCircle size={15} className="mt-0.5 shrink-0" /> {exportError}
                  </p>
                ) : null}
                {exportMessage ? (
                  <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-xs font-medium text-emerald-800" role="status">
                    {exportMessage}
                  </p>
                ) : null}
                {creativeErrors[currentListing.id] && currentCreativeImage ? (
                  <p className="mt-3 text-xs text-amber-800" role="status">
                    The retry failed; the previous AI Creative image is still shown.
                  </p>
                ) : null}
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSlideIndex(Math.max(0, safeSlideIndex - 1))}
                    disabled={safeSlideIndex <= 0}
                    aria-label="Previous slide"
                    className="rounded-full border border-slate-200 p-2.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIndex(Math.min(slides.length - 1, safeSlideIndex + 1))}
                    disabled={safeSlideIndex >= slides.length - 1}
                    aria-label="Next slide"
                    className="rounded-full border border-slate-200 p-2.5 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight size={18} />
                  </button>
                  <span className="ml-1 text-sm font-semibold text-slate-600">
                    Slide {safeSlideIndex + 1} of {slides.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void exportCurrentSlide()}
                    disabled={exporting !== null}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {exporting === "current" ? (
                      <><LoaderCircle className="animate-spin" size={16} /> Preparing PNG</>
                    ) : (
                      <><ArrowDownToLine size={16} /> Download slide</>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void exportAllSlides()}
                    disabled={exporting !== null || !slides.some((slide) => slide.design)}
                    className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-950 hover:brightness-95 disabled:opacity-50"
                    style={{ background: brand.colors.primary }}
                  >
                    {exporting === "all" ? (
                      <><LoaderCircle className="animate-spin" size={16} /> Downloading slides</>
                    ) : (
                      <><Download size={16} /> Download all</>
                    )}
                  </button>
                </div>
              </div>
              <p className="mt-3 text-center text-xs text-slate-400">
                Square canvas · 1080 × 1080 px PNG · controls are excluded from downloads
              </p>
            </div>
          ) : (
            <div className="flex min-h-[440px] flex-col items-center justify-center px-6 py-12 text-center sm:min-h-[560px]">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "#FFF6DF", color: brand.ui.navy }}>
                <ImageIcon size={28} aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-slate-800">
                Your branded post will appear here
              </h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                Extract at least three listings, then generate a Smart Design or choose the clearly labelled manual template.
              </p>
              {listings.length ? (
                <p className="mt-4 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
                  {listings.length} listing{listings.length === 1 ? "" : "s"} ready
                </p>
              ) : null}
            </div>
          )}
        </section>
      </section>

      <div
        aria-hidden="true"
        className="pointer-events-none fixed left-[-12000px] top-0 z-50"
        style={{ width: 1080, height: 1080 }}
      >
        {slides.map(({ listing, design }) => {
          if (!design) return null;
          const creativeImage =
            creativePhotoIndexes[listing.id] === design.selectedPhotoIndex
              ? creativeImages[listing.id]
              : undefined;
          const photoSource =
            photoSources[getPhotoKey(listing.id, design.selectedPhotoIndex)];
          const imageSource = creativeImage
            ? `data:${creativeImage.mimeType};base64,${creativeImage.data}`
            : photoSource;
          return (
            <PostPreview
              key={`export-${listing.id}`}
              ref={(node) => {
                if (node) exportRenderersRef.current.set(listing.id, node);
                else exportRenderersRef.current.delete(listing.id);
              }}
              listing={listing}
              design={design}
              imageSource={imageSource}
            />
          );
        })}
      </div>
    </div>
  );
}

function TextEditor({
  label,
  value,
  maxLength,
  multiline = false,
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  multiline?: boolean;
  onChange: (value: string) => void;
}) {
  const Component = multiline ? "textarea" : "input";
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="mb-1.5 flex items-center justify-between">
        {label}
        <span className="font-normal text-slate-400">{value.length}/{maxLength}</span>
      </span>
      <Component
        value={value}
        maxLength={maxLength}
        rows={multiline ? 4 : undefined}
        onChange={(event) => onChange(event.target.value)}
        className="w-full resize-y rounded-lg border border-slate-200 px-2.5 py-2 text-sm font-normal text-slate-800 outline-none focus:border-sky-600"
      />
    </label>
  );
}

function getPhotoKey(listingId: string, photoIndex: number): string {
  return `${listingId}:${photoIndex}`;
}

async function renderPng(node: HTMLDivElement): Promise<string> {
  await waitForAssets(node);
  const png = await toPng(node, {
    width: 1080,
    height: 1080,
    canvasWidth: 1080,
    canvasHeight: 1080,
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
  const dimensions = new DataView(bytes.buffer);
  if (dimensions.getUint32(16) !== 1080 || dimensions.getUint32(20) !== 1080) {
    throw new Error("The exported image is not exactly 1080 × 1080 pixels.");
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
            () => reject(new Error("A post image failed to load; check the logo or selected photograph.")),
            { once: true },
          );
        });
      }
      if (image.naturalWidth === 0) {
        throw new Error("A post image failed to load; check the logo or selected photograph.");
      }
      if (typeof image.decode === "function") await image.decode();
    }),
  );
}

function waitForRender(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => resolve()),
    );
  });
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

function fileName(listing: Listing, slideIndex: number): string {
  const slug = listing.id.replace(/[^a-z0-9-]/gi, "-").toLowerCase();
  return `gofloaters-${slug}-slide-${String(slideIndex + 1).padStart(2, "0")}.png`;
}

async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        await task(items[index]);
      }
    },
  );
  await Promise.all(workers);
}
