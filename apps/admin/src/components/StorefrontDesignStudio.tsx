import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_STOREFRONT_DESIGN_CONFIG,
  StorefrontDesignConfig,
} from "@muschio/types";
import {
  CheckCircle2,
  Eye,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Monitor,
  RotateCcw,
  Save,
  Send,
  Smartphone,
  Tablet,
  AlertTriangle,
} from "lucide-react";

interface DesignHistoryEntry {
  id: string;
  version: number;
  eventName: string;
  adminEmail?: string | null;
  note?: string | null;
  createdAt: string;
}

interface StorefrontDesignStudioProps {
  authHeaders: Record<string, string>;
  onNotification?: (message: string, type?: "success" | "error") => void;
  onPublishedConfigChange?: (config: StorefrontDesignConfig) => void;
}

type StudioSection = "collections" | "brands" | "gallery" | "footer" | "history";

export function StorefrontDesignStudio({
  authHeaders,
  onNotification,
  onPublishedConfigChange,
}: StorefrontDesignStudioProps) {
  const [section, setSection] = useState<StudioSection>("collections");
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "tablet" | "desktop">("mobile");
  const [draft, setDraft] = useState<StorefrontDesignConfig>(DEFAULT_STOREFRONT_DESIGN_CONFIG);
  const [published, setPublished] = useState<StorefrontDesignConfig>(DEFAULT_STOREFRONT_DESIGN_CONFIG);
  const [history, setHistory] = useState<DesignHistoryEntry[]>([]);
  const [hasServerDraft, setHasServerDraft] = useState(false);
  const [dirtyLocal, setDirtyLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  const authTokenHeader = authHeaders?.Authorization || "";
  const onPublishedRef = useRef(onPublishedConfigChange);
  onPublishedRef.current = onPublishedConfigChange;

  const loadState = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = authTokenHeader ? { Authorization: authTokenHeader } : {};
      const res = await fetch("/api/v1/admin/design-config", { headers, cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `Failed to load design configuration (${res.status})`);
      }
      const data = json.data;
      setPublished(data.published || DEFAULT_STOREFRONT_DESIGN_CONFIG);
      setDraft(data.draft || data.published || DEFAULT_STOREFRONT_DESIGN_CONFIG);
      setHasServerDraft(Boolean(data.hasDraftChanges));
      setHistory(Array.isArray(data.history) ? data.history : []);
      setDirtyLocal(false);
      onPublishedRef.current?.(data.published || DEFAULT_STOREFRONT_DESIGN_CONFIG);
    } catch (err: any) {
      setStatusMessage({ kind: "error", text: err?.message || "Failed to load design settings." });
    } finally {
      setLoading(false);
    }
  }, [authTokenHeader]);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (!dirtyLocal) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirtyLocal]);

  const patchCollection = (patch: Partial<StorefrontDesignConfig["collectionTemplate"]>) => {
    setDraft((prev) => ({ ...prev, collectionTemplate: { ...prev.collectionTemplate, ...patch } }));
    setDirtyLocal(true);
  };

  const patchBrandDir = (patch: Partial<StorefrontDesignConfig["brandDirectory"]>) => {
    setDraft((prev) => ({ ...prev, brandDirectory: { ...prev.brandDirectory, ...patch } }));
    setDirtyLocal(true);
  };

  const patchGallery = (patch: Partial<StorefrontDesignConfig["productGallery"]>) => {
    setDraft((prev) => ({ ...prev, productGallery: { ...prev.productGallery, ...patch } }));
    setDirtyLocal(true);
  };

  const handleAction = async (action: "draft" | "publish" | "reset" | "rollback", versionId?: string) => {
    setBusyAction(action);
    setStatusMessage(null);
    try {
      const endpoint =
        action === "draft"
          ? "/api/v1/admin/design-config/draft"
          : action === "publish"
            ? "/api/v1/admin/design-config/publish"
            : action === "reset"
              ? "/api/v1/admin/design-config/reset"
              : "/api/v1/admin/design-config/rollback";
      const method = action === "draft" ? "PUT" : "POST";
      const bodyPayload =
        action === "rollback"
          ? { versionId }
          : action === "publish"
            ? { config: draft, note: "Published from Admin Design Studio" }
            : action === "draft"
              ? draft
              : {};

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || `Action failed (${res.status})`);
      }

      await loadState();
      const msg =
        action === "draft"
          ? "Draft saved without affecting the live storefront."
          : action === "publish"
            ? "Configuration published and synced to the live storefront."
            : action === "reset"
              ? "Design settings restored to system defaults."
              : "Previous configuration snapshot restored and published.";
      setStatusMessage({ kind: "success", text: msg });
      onNotification?.(msg, "success");
    } catch (err: any) {
      const msg = err?.message || "Failed to update storefront design settings.";
      setStatusMessage({ kind: "error", text: msg });
      onNotification?.(msg, "error");
    } finally {
      setBusyAction(null);
    }
  };

  const ct = draft.collectionTemplate;
  const bd = draft.brandDirectory;
  const pg = draft.productGallery;

  if (loading) {
    return (
      <div className="p-8 border border-neutral-200 dark:border-neutral-800 rounded bg-white dark:bg-neutral-950 flex items-center gap-3 text-xs text-neutral-500">
        <Loader2 size={16} className="animate-spin" />
        <span>Loading centralized storefront design configuration...</span>
      </div>
    );
  }

  return (
    <div data-testid="storefront-design-studio" className="space-y-6">
      {/* Top Publishing Bar */}
      <div className="p-4 sm:p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-light">
                Storefront Design System & Pages
              </h3>
              {(dirtyLocal || hasServerDraft) && (
                <span
                  data-testid="design-unsaved-badge"
                  className="px-2 py-0.5 text-[11px] rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-medium inline-flex items-center gap-1"
                >
                  <AlertTriangle size={12} />
                  {dirtyLocal ? "Unsaved edits" : "Unpublished draft on server"}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              Single source of truth for collections, product cards, brand directory, mobile swipe gallery, and footer.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="design-save-draft-btn"
              disabled={busyAction !== null}
              onClick={() => handleAction("draft")}
              className="px-3.5 py-2 text-xs font-medium rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-50 dark:hover:bg-neutral-800 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {busyAction === "draft" ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              data-testid="design-publish-btn"
              disabled={busyAction !== null}
              onClick={() => handleAction("publish")}
              className="px-4 py-2 text-xs font-semibold rounded bg-black text-white dark:bg-white dark:text-black hover:opacity-90 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {busyAction === "publish" ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
              <span>Publish Live</span>
            </button>

            <button
              type="button"
              data-testid="design-reset-btn"
              disabled={busyAction !== null}
              onClick={() => handleAction("reset")}
              className="px-3 py-2 text-xs rounded border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RotateCcw size={13} />
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div
            data-testid="design-status-banner"
            className={`p-3 rounded text-xs flex items-center gap-2 border ${
              statusMessage.kind === "success"
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                : "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
            }`}
          >
            <CheckCircle2 size={14} />
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          {([
            ["collections", "Design System → Collection Templates & Cards", LayoutGrid],
            ["brands", "Pages → Brand Directory", Eye],
            ["gallery", "Pages → Product Image Gallery", ImageIcon],
            ["footer", "Navigation & Footer", Monitor],
            ["history", `Publishing & History (${history.length})`, History],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              data-testid={`studio-tab-${key}`}
              onClick={() => setSection(key)}
              className={`px-3 py-1.5 rounded text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                section === key
                  ? "bg-black text-white dark:bg-white dark:text-black"
                  : "bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800"
              }`}
            >
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Editor + Responsive Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-5 text-xs">
          {section === "collections" && (
            <div className="space-y-5">
              <h4 className="font-serif text-base text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
                Global Collection Template & Product Cards
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="block text-neutral-500 mb-1">Layout</label>
                  <select
                    data-testid="setting-collection-layout"
                    value={ct.layout}
                    onChange={(e) => patchCollection({ layout: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="carousel">Carousel</option>
                    <option value="grid">Grid</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Header Style</label>
                  <select
                    value={ct.headerStyle}
                    onChange={(e) => patchCollection({ headerStyle: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="compact">Compact</option>
                    <option value="editorial">Editorial Divider</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Title Size</label>
                  <select
                    value={ct.titleSize}
                    onChange={(e) => patchCollection({ titleSize: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Title Weight</label>
                  <select
                    value={ct.titleWeight}
                    onChange={(e) => patchCollection({ titleWeight: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="normal">Normal</option>
                    <option value="medium">Medium</option>
                    <option value="semibold">Semibold</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Product Image Ratio</label>
                  <select
                    data-testid="setting-card-ratio"
                    value={ct.imageRatio}
                    onChange={(e) => patchCollection({ imageRatio: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="1/1">1:1 Square</option>
                    <option value="4/5">4:5 Portrait</option>
                    <option value="3/4">3:4 Editorial</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Image Fit</label>
                  <select
                    data-testid="setting-card-fit"
                    value={ct.imageFit}
                    onChange={(e) => patchCollection({ imageFit: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="contain">Contain (Preserve Bottle)</option>
                    <option value="cover">Cover</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Card Size</label>
                  <select
                    data-testid="setting-card-size"
                    value={ct.cardSize}
                    onChange={(e) => patchCollection({ cardSize: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="compact">Compact</option>
                    <option value="standard">Standard</option>
                    <option value="spacious">Spacious</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">Max Product Name Lines</label>
                  <select
                    value={ct.nameMaxLines}
                    onChange={(e) => patchCollection({ nameMaxLines: Number(e.target.value) })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value={1}>1 Line</option>
                    <option value={2}>2 Lines</option>
                    <option value={3}>3 Lines</option>
                  </select>
                </div>

                <div>
                  <label className="block text-neutral-500 mb-1">View All Position</label>
                  <select
                    value={ct.viewAllPosition}
                    onChange={(e) => patchCollection({ viewAllPosition: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="right">Same Row End</option>
                    <option value="below">Below Title</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-neutral-500 mb-1">Small Mobile Cards</label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    max={3}
                    value={ct.smallMobileCards}
                    onChange={(e) => patchCollection({ smallMobileCards: Number(e.target.value) || 2 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Mobile Cards</label>
                  <input
                    data-testid="setting-mobile-cards"
                    type="number"
                    step="0.5"
                    min={1.5}
                    max={3.5}
                    value={ct.standardMobileCards}
                    onChange={(e) => patchCollection({ standardMobileCards: Number(e.target.value) || 2.5 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Tablet Cards</label>
                  <input
                    type="number"
                    min={2}
                    max={5}
                    value={ct.tabletCards}
                    onChange={(e) => patchCollection({ tabletCards: Number(e.target.value) || 3 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Desktop Cards</label>
                  <input
                    data-testid="setting-desktop-cards"
                    type="number"
                    min={3}
                    max={6}
                    value={ct.desktopCards}
                    onChange={(e) => patchCollection({ desktopCards: Number(e.target.value) || 5 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Mobile Grid Cols</label>
                  <input
                    type="number"
                    min={1}
                    max={3}
                    value={ct.mobileGridColumns}
                    onChange={(e) => patchCollection({ mobileGridColumns: Number(e.target.value) || 2 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-500 mb-1">View All Label (EN)</label>
                  <input
                    type="text"
                    value={ct.viewAllLabelEn}
                    onChange={(e) => patchCollection({ viewAllLabelEn: e.target.value })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">View All Label (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={ct.viewAllLabelAr}
                    onChange={(e) => patchCollection({ viewAllLabelAr: e.target.value })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                {([
                  ["showViewAll", "Show View All"],
                  ["showFilters", "Collection Filters"],
                  ["showEyebrow", "Show Eyebrow"],
                  ["showDescription", "Show Description"],
                  ["cardBorders", "Card Borders"],
                  ["cardShadows", "Card Shadows"],
                  ["showWishlist", "Wishlist Icon"],
                  ["showBrandName", "Brand Name"],
                  ["showBottleSize", "Bottle Size"],
                  ["showDiscountBadge", "Discount Badge"],
                  ["showDesktopArrows", "Desktop Arrows"],
                  ["showMobileArrows", "Mobile Arrows"],
                  ["showPagination", "Carousel Dots"],
                  ["autoplay", "Autoplay"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(ct[key])}
                      onChange={(e) => patchCollection({ [key]: e.target.checked } as any)}
                      className="rounded border-neutral-400"
                    />
                    <span className="text-neutral-800 dark:text-neutral-200">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {section === "brands" && (
            <div className="space-y-5">
              <h4 className="font-serif text-base text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
                Brand Directory Page Settings
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-500 mb-1">Page Heading (EN)</label>
                  <input
                    type="text"
                    value={bd.headingEn}
                    onChange={(e) => patchBrandDir({ headingEn: e.target.value })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Page Heading (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={bd.headingAr}
                    onChange={(e) => patchBrandDir({ headingAr: e.target.value })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Subtitle (EN)</label>
                  <input
                    type="text"
                    value={bd.subtitleEn}
                    onChange={(e) => patchBrandDir({ subtitleEn: e.target.value })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Description (EN)</label>
                  <input
                    type="text"
                    value={bd.descriptionEn}
                    onChange={(e) => patchBrandDir({ descriptionEn: e.target.value })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-neutral-500 mb-1">Layout Mode</label>
                  <select
                    data-testid="setting-brand-layout"
                    value={bd.layout}
                    onChange={(e) => patchBrandDir({ layout: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="list">List (Default)</option>
                    <option value="grid">Grid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Display Mode</label>
                  <select
                    data-testid="setting-brand-display-mode"
                    value={bd.displayMode}
                    onChange={(e) => patchBrandDir({ displayMode: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="name_only">Brand Name Only</option>
                    <option value="logo_and_name">Logo + Name</option>
                    <option value="image_and_name">Image + Name</option>
                    <option value="logo_only">Logo Only (Fallback Name)</option>
                    <option value="image_only">Image Only (Fallback Name)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Sorting</label>
                  <select
                    value={bd.sortOrder}
                    onChange={(e) => patchBrandDir({ sortOrder: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="az">A–Z</option>
                    <option value="za">Z–A</option>
                    <option value="custom">Custom / Server Order</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Logo Size</label>
                  <select
                    value={bd.logoSize}
                    onChange={(e) => patchBrandDir({ logoSize: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="sm">Small</option>
                    <option value="md">Medium</option>
                    <option value="lg">Large</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Image Aspect</label>
                  <select
                    value={bd.imageRatio}
                    onChange={(e) => patchBrandDir({ imageRatio: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="16/9">16:9 Wide</option>
                    <option value="4/3">4:3</option>
                    <option value="1/1">1:1 Square</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Name Alignment</label>
                  <select
                    value={bd.nameAlignment}
                    onChange={(e) => patchBrandDir({ nameAlignment: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="start">Start</option>
                    <option value="center">Center</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Mobile Grid Cols</label>
                  <input
                    type="number"
                    min={1}
                    max={3}
                    value={bd.mobileColumns}
                    onChange={(e) => patchBrandDir({ mobileColumns: Number(e.target.value) || 2 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Tablet Grid Cols</label>
                  <input
                    type="number"
                    min={2}
                    max={4}
                    value={bd.tabletColumns}
                    onChange={(e) => patchBrandDir({ tabletColumns: Number(e.target.value) || 3 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Desktop Grid Cols</label>
                  <input
                    type="number"
                    min={2}
                    max={6}
                    value={bd.desktopColumns}
                    onChange={(e) => patchBrandDir({ desktopColumns: Number(e.target.value) || 5 })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                {([
                  ["showLogo", "Show Logo"],
                  ["showImage", "Show Image"],
                  ["showDescriptions", "Show Descriptions"],
                  ["showCountry", "Show Country"],
                  ["showClassification", "Show Type"],
                  ["cardBorders", "Card Borders"],
                  ["showBrandCount", "Brand Count"],
                  ["showSearch", "Search Bar"],
                  ["showAlphabetFilter", "A–Z Filters"],
                  ["groupAlphabetically", "A–Z Grouping"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(bd[key])}
                      onChange={(e) => patchBrandDir({ [key]: e.target.checked } as any)}
                      className="rounded border-neutral-400"
                    />
                    <span className="text-neutral-800 dark:text-neutral-200">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {section === "gallery" && (
            <div className="space-y-5">
              <h4 className="font-serif text-base text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
                Product Image Gallery Settings
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-neutral-500 mb-1">Thumbnail Position</label>
                  <select
                    value={pg.thumbnailPosition}
                    onChange={(e) => patchGallery({ thumbnailPosition: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="bottom">Bottom Row</option>
                    <option value="side">Left Rail (Desktop)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Gallery Image Fit</label>
                  <select
                    value={pg.imageFit}
                    onChange={(e) => patchGallery({ imageFit: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="contain">Contain (Full Bottle)</option>
                    <option value="cover">Cover</option>
                  </select>
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Aspect Ratio</label>
                  <select
                    value={pg.aspectRatio}
                    onChange={(e) => patchGallery({ aspectRatio: e.target.value as any })}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  >
                    <option value="4/5">4:5 Portrait</option>
                    <option value="1/1">1:1 Square</option>
                    <option value="3/4">3:4 Editorial</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                {([
                  ["mobileSwipe", "Mobile Touch Swipe"],
                  ["showThumbnails", "Thumbnails"],
                  ["showPaginationDots", "Pagination Dots"],
                  ["showZoom", "Image Zoom"],
                  ["showNavControls", "Nav Arrows"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pg[key])}
                      onChange={(e) => patchGallery({ [key]: e.target.checked } as any)}
                      className="rounded border-neutral-400"
                    />
                    <span className="text-neutral-800 dark:text-neutral-200">{label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {section === "footer" && (
            <div className="space-y-5">
              <h4 className="font-serif text-base text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
                Navigation, Newsletter & Footer Display
              </h4>
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.footer.showBrandCountry)}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, showBrandCountry: e.target.checked },
                      }));
                      setDirtyLocal(true);
                    }}
                  />
                  <span>Include country-of-origin suffix beside footer brand links (off by default)</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.footer.showNewsletter !== false}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, showNewsletter: e.target.checked },
                      }));
                      setDirtyLocal(true);
                    }}
                  />
                  <span>Show Newsletter module above the storefront footer</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.footer.showNewsletterPreferences !== false}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, showNewsletterPreferences: e.target.checked },
                      }));
                      setDirtyLocal(true);
                    }}
                  />
                  <span>Allow subscribers to pick fragrance interest chips (New Arrivals, Oud & Rare, Sample Sets, Offers)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                <div>
                  <label className="block text-neutral-500 mb-1">Newsletter Eyebrow (EN)</label>
                  <input
                    type="text"
                    value={draft.footer.newsletterEyebrowEn ?? "PRIVATE LIST"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterEyebrowEn: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Newsletter Eyebrow (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.footer.newsletterEyebrowAr ?? "القائمة الخاصة"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterEyebrowAr: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Heading (EN)</label>
                  <input
                    type="text"
                    value={draft.footer.newsletterTitleEn ?? "Stay Ahead of New Releases"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterTitleEn: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Heading (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.footer.newsletterTitleAr ?? "كن أول من يعرف عن الإصدارات الجديدة"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterTitleAr: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Subtitle (EN)</label>
                  <input
                    type="text"
                    value={draft.footer.newsletterSubtitleEn ?? "Early access to rare bottles, seasonal restocks, and private UAE offers."}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterSubtitleEn: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Subtitle (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.footer.newsletterSubtitleAr ?? "وصول مبكر لأندر العطور، التوفرات الموسمية، والعروض الخاصة داخل الإمارات."}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterSubtitleAr: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Email Placeholder (EN)</label>
                  <input
                    type="text"
                    value={draft.footer.newsletterPlaceholderEn ?? "Enter your email address"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterPlaceholderEn: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Email Placeholder (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.footer.newsletterPlaceholderAr ?? "أدخل بريدك الإلكتروني"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterPlaceholderAr: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Button Label (EN)</label>
                  <input
                    type="text"
                    value={draft.footer.newsletterButtonEn ?? "Subscribe"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterButtonEn: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">Button Label (AR)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={draft.footer.newsletterButtonAr ?? "اشترك الآن"}
                    onChange={(e) => {
                      setDraft((prev) => ({
                        ...prev,
                        footer: { ...prev.footer, newsletterButtonAr: e.target.value },
                      }));
                      setDirtyLocal(true);
                    }}
                    className="w-full p-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black"
                  />
                </div>
              </div>

              <p className="text-neutral-500">
                Footer social handles, concierge phone/email, tagline, and copyright remain managed below in Channels & Footer Copy.
              </p>
            </div>
          )}

          {section === "history" && (
            <div className="space-y-3">
              <h4 className="font-serif text-base text-neutral-900 dark:text-white border-b border-neutral-200 dark:border-neutral-800 pb-2">
                Published Configuration Snapshots & Rollback
              </h4>
              {history.length === 0 ? (
                <p className="text-neutral-500 py-4">No published revisions recorded yet. Publish changes to create Version 1.</p>
              ) : (
                <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {history.map((item) => (
                    <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="font-medium text-neutral-900 dark:text-white">
                          v{item.version} · {item.eventName.replaceAll("STOREFRONT_DESIGN_", "")}
                        </p>
                        <p className="text-[11px] text-neutral-500">
                          {item.adminEmail || "Admin"} · {new Date(item.createdAt).toLocaleString()} {item.note ? `· ${item.note}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => handleAction("rollback", item.id)}
                        className="px-3 py-1.5 text-[11px] rounded border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 self-start sm:self-auto"
                      >
                        Restore Snapshot
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Responsive Preview Panel */}
        <div className="xl:col-span-5 p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-3">
          <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
            <span className="text-xs font-semibold text-neutral-900 dark:text-white">
              Live Preview ({published === draft && !dirtyLocal ? "Synced" : "Draft"})
            </span>
            <div className="flex items-center gap-1">
              {([
                ["mobile", Smartphone, "Mobile preview"],
                ["tablet", Tablet, "Tablet preview"],
                ["desktop", Monitor, "Desktop preview"],
              ] as const).map(([dev, Icon, aria]) => (
                <button
                  key={dev}
                  type="button"
                  aria-label={aria}
                  onClick={() => setPreviewDevice(dev)}
                  className={`p-1.5 rounded ${
                    previewDevice === dev
                      ? "bg-black text-white dark:bg-white dark:text-black"
                      : "text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  <Icon size={13} />
                </button>
              ))}
            </div>
          </div>

          <div
            data-testid="design-live-preview"
            data-preview-device={previewDevice}
            className={`mx-auto border border-neutral-200 dark:border-neutral-800 rounded p-3 bg-[#FAF9F6] dark:bg-neutral-900 space-y-3 transition-all ${
              previewDevice === "mobile"
                ? "max-w-[320px]"
                : previewDevice === "tablet"
                  ? "max-w-[460px]"
                  : "w-full"
            }`}
          >
            {/* Preview Collection Header */}
            <div className="flex items-center justify-between gap-2">
              <span className="font-serif text-sm text-neutral-900 dark:text-white font-medium truncate">
                Curated Picks
              </span>
              {ct.showViewAll && (
                <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-300 shrink-0">
                  {ct.viewAllLabelEn} →
                </span>
              )}
            </div>

            {/* Preview Cards Row */}
            <div
              className="grid gap-2"
              style={{
                gridTemplateColumns:
                  previewDevice === "mobile"
                    ? `repeat(${Math.round(ct.standardMobileCards)}, minmax(0, 1fr))`
                    : previewDevice === "tablet"
                      ? `repeat(${Math.min(4, ct.tabletCards)}, minmax(0, 1fr))`
                      : `repeat(${Math.min(5, ct.desktopCards)}, minmax(0, 1fr))`,
              }}
            >
              {[1, 2, 3, 4, 5].slice(0, previewDevice === "mobile" ? 3 : 5).map((n) => (
                <div
                  key={n}
                  className={`rounded-sm ${ct.cardBorders ? "border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black p-1.5" : ""} ${ct.cardShadows ? "shadow-xs" : ""}`}
                >
                  <div
                    className={`w-full bg-neutral-200/70 dark:bg-neutral-800 rounded-sm ${
                      ct.imageRatio === "1/1"
                        ? "aspect-square"
                        : ct.imageRatio === "3/4"
                          ? "aspect-[3/4]"
                          : "aspect-[4/5]"
                    }`}
                  />
                  {ct.showBrandName && <div className="mt-1.5 h-2 w-10 bg-neutral-400/50 rounded" />}
                  <div className="mt-1 h-2.5 w-16 bg-neutral-700/40 dark:bg-neutral-300/40 rounded" />
                  <div className="mt-1 h-2 w-12 bg-neutral-500/40 rounded" />
                </div>
              ))}
            </div>

            {/* Preview Brand Directory Sample */}
            <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 space-y-1">
              <div className="flex items-center justify-between text-[10px] text-neutral-500">
                <span>{bd.headingEn}</span>
                <span>{bd.layout.toUpperCase()} · {bd.displayMode}</span>
              </div>
              <div className={bd.layout === "list" ? "space-y-1" : "grid grid-cols-2 gap-1.5"}>
                {["Amouage", "Byredo", "Creed"].map((b) => (
                  <div
                    key={b}
                    className={`text-[11px] px-2 py-1 text-neutral-900 dark:text-neutral-100 ${
                      bd.cardBorders ? "border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-black rounded-sm" : "border-b border-neutral-200 dark:border-neutral-800"
                    }`}
                  >
                    {b}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
