import React, { useState, useEffect, useCallback, useMemo } from "react";
import type { HomepageCollectionItem, HomepageCollectionsConfig } from "@muschio/types";
import {
  GripVertical,
  Eye,
  EyeOff,
  Plus,
  X,
  ArrowUp,
  ArrowDown,
  Save,
  RotateCcw,
  Layers,
  LayoutList,
  Search,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";

interface ManagedCollectionSummary {
  id: string;
  nameEn: string;
  nameAr: string;
  slug: string;
  heroImageUrl?: string | null;
  isFeatured: boolean;
  totalProducts: number;
  publishedProducts: number;
}

interface HomepageCollectionsManagerProps {
  authHeaders?: Record<string, string>;
  onSaved?: (config: HomepageCollectionsConfig) => void;
  onNotification?: (message: string, type: "success" | "error") => void;
}

type ListKind = "tabs" | "sections";

const EMPTY_CONFIG: HomepageCollectionsConfig = {
  isConfigured: false,
  showTabsBar: true,
  showAllTab: true,
  tabs: [],
  sections: [],
};

function reorderArray<T>(list: T[], fromIndex: number, toIndex: number): T[] {
  if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= list.length || toIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  if (moved === undefined) return list;
  next.splice(toIndex, 0, moved);
  return next;
}

export function HomepageCollectionsManager({
  authHeaders,
  onSaved,
  onNotification,
}: HomepageCollectionsManagerProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [collections, setCollections] = useState<ManagedCollectionSummary[]>([]);
  const [savedConfig, setSavedConfig] = useState<HomepageCollectionsConfig>(EMPTY_CONFIG);
  const [draft, setDraft] = useState<HomepageCollectionsConfig>(EMPTY_CONFIG);

  const [tabSearch, setTabSearch] = useState("");
  const [sectionSearch, setSectionSearch] = useState("");

  // Drag-and-drop state isolated per list so tabs and sections cannot accidentally cross-drop
  const [dragState, setDragState] = useState<{ kind: ListKind; index: number } | null>(null);
  const [dragOverState, setDragOverState] = useState<{ kind: ListKind; index: number } | null>(null);

  const collectionsById = useMemo(() => {
    const map = new Map<string, ManagedCollectionSummary>();
    for (const c of collections) map.set(c.id, c);
    return map;
  }, [collections]);

  const authHeaderValue = authHeaders?.Authorization || "";

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch("/api/v1/admin/homepage-collections", {
        headers: {
          "Content-Type": "application/json",
          ...(authHeaderValue ? { Authorization: authHeaderValue } : {}),
        },
        cache: "no-store",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to load homepage collection settings");
      }
      const fetchedConfig: HomepageCollectionsConfig = {
        ...EMPTY_CONFIG,
        ...(json.data?.config || {}),
        tabs: Array.isArray(json.data?.config?.tabs) ? json.data.config.tabs : [],
        sections: Array.isArray(json.data?.config?.sections) ? json.data.config.sections : [],
      };
      const fetchedCollections: ManagedCollectionSummary[] = Array.isArray(json.data?.collections)
        ? json.data.collections
        : [];
      setSavedConfig(fetchedConfig);
      setDraft(fetchedConfig);
      setCollections(fetchedCollections);
    } catch (err: any) {
      setLoadError(err?.message || "Unable to load homepage collection settings");
    } finally {
      setLoading(false);
    }
  }, [authHeaderValue]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedConfig),
    [draft, savedConfig],
  );

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/v1/admin/homepage-collections", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(authHeaders || {}),
        },
        body: JSON.stringify({
          ...draft,
          isConfigured: true,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        throw new Error(json?.error?.message || "Failed to save homepage collections");
      }
      const persisted: HomepageCollectionsConfig = {
        ...EMPTY_CONFIG,
        ...(json.data || {}),
        isConfigured: true,
      };
      setSavedConfig(persisted);
      setDraft(persisted);
      onSaved?.(persisted);
      onNotification?.("Homepage collection display settings saved and live.", "success");
    } catch (err: any) {
      onNotification?.(err?.message || "Failed to save homepage collection settings", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    setDraft(savedConfig);
  };

  const handleImportCurrentlyFeatured = () => {
    const featuredIds = collections.filter((c) => c.isFeatured).map((c) => ({
      collectionId: c.id,
      isVisible: true,
    }));
    setDraft((prev) => ({
      ...prev,
      isConfigured: true,
      tabs: [...featuredIds],
      sections: [...featuredIds],
    }));
  };

  const addItem = (kind: ListKind, collectionId: string) => {
    setDraft((prev) => {
      const list = prev[kind];
      if (list.some((item) => item.collectionId === collectionId)) return prev;
      return {
        ...prev,
        [kind]: [...list, { collectionId, isVisible: true }],
      };
    });
  };

  const removeItem = (kind: ListKind, collectionId: string) => {
    setDraft((prev) => ({
      ...prev,
      [kind]: prev[kind].filter((item) => item.collectionId !== collectionId),
    }));
  };

  const toggleItemVisibility = (kind: ListKind, collectionId: string) => {
    setDraft((prev) => ({
      ...prev,
      [kind]: prev[kind].map((item) =>
        item.collectionId === collectionId ? { ...item, isVisible: !item.isVisible } : item,
      ),
    }));
  };

  const moveItem = (kind: ListKind, fromIndex: number, toIndex: number) => {
    setDraft((prev) => ({
      ...prev,
      [kind]: reorderArray(prev[kind], fromIndex, toIndex),
    }));
  };

  const handleDragStart = (kind: ListKind, index: number, e: React.DragEvent) => {
    setDragState({ kind, index });
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", `${kind}:${index}`);
  };

  const handleDragOver = (kind: ListKind, index: number, e: React.DragEvent) => {
    if (!dragState || dragState.kind !== kind) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (!dragOverState || dragOverState.kind !== kind || dragOverState.index !== index) {
      setDragOverState({ kind, index });
    }
  };

  const handleDrop = (kind: ListKind, targetIndex: number, e: React.DragEvent) => {
    e.preventDefault();
    if (dragState && dragState.kind === kind && dragState.index !== targetIndex) {
      moveItem(kind, dragState.index, targetIndex);
    }
    setDragState(null);
    setDragOverState(null);
  };

  const handleDragEnd = () => {
    setDragState(null);
    setDragOverState(null);
  };

  const renderPanel = (
    kind: ListKind,
    title: string,
    description: string,
    icon: React.ReactNode,
    searchValue: string,
    setSearchValue: (value: string) => void,
    headerControls?: React.ReactNode,
  ) => {
    const items = draft[kind];
    const selectedIds = new Set(items.map((item) => item.collectionId));
    const visibleCount = items.filter((item) => item.isVisible && (collectionsById.get(item.collectionId)?.publishedProducts ?? 0) > 0).length;

    const availableCollections = collections.filter((c) => {
      if (selectedIds.has(c.id)) return false;
      if (!searchValue.trim()) return true;
      const q = searchValue.toLowerCase();
      return (
        c.nameEn.toLowerCase().includes(q) ||
        c.nameAr.toLowerCase().includes(q) ||
        c.slug.toLowerCase().includes(q)
      );
    });

    return (
      <section className="flex flex-col rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950 overflow-hidden shadow-sm">
        {/* Panel Header */}
        <div className="border-b border-neutral-200 bg-neutral-50/70 px-5 py-4 dark:border-neutral-800 dark:bg-neutral-900/40">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black text-white dark:bg-white dark:text-black">
                {icon}
              </div>
              <div className="min-w-0">
                <h3 className="font-serif text-base font-medium text-neutral-900 dark:text-white">
                  {title}
                </h3>
                <p className="mt-0.5 text-xs text-neutral-600 dark:text-neutral-400">
                  {description}
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full border border-neutral-200 bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
              {visibleCount} Live / {items.length} Added
            </span>
          </div>
          {headerControls && <div className="mt-3 pt-3 border-t border-neutral-200/80 dark:border-neutral-800">{headerControls}</div>}
        </div>

        {/* Ordered Selected List (Drag & Drop) */}
        <div className="flex-1 space-y-2 p-5">
          <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            <span>Display Order (Drag to Reorder)</span>
            <span>Visibility</span>
          </div>

          {items.length === 0 ? (
            <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50/50 px-4 py-8 text-center dark:border-neutral-800 dark:bg-neutral-900/20">
              <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                No collections selected for {kind === "tabs" ? "tabs" : "individual sections"}.
              </p>
              <p className="mt-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                Add collections from the available list below.
              </p>
            </div>
          ) : (
            <ul className="space-y-2" aria-label={`${title} display order`}>
              {items.map((item: HomepageCollectionItem, index: number) => {
                const col = collectionsById.get(item.collectionId);
                const isDragging = dragState?.kind === kind && dragState.index === index;
                const isDragOver = dragOverState?.kind === kind && dragOverState.index === index && dragState?.index !== index;
                const hasNoPublished = col ? col.publishedProducts === 0 : false;

                return (
                  <li
                    key={item.collectionId}
                    draggable
                    onDragStart={(e) => handleDragStart(kind, index, e)}
                    onDragOver={(e) => handleDragOver(kind, index, e)}
                    onDrop={(e) => handleDrop(kind, index, e)}
                    onDragEnd={handleDragEnd}
                    className={`group flex items-center gap-2.5 rounded-lg border px-3 py-2.5 transition-all ${
                      isDragging
                        ? "opacity-40 border-dashed border-neutral-500 bg-neutral-100 dark:bg-neutral-900"
                        : isDragOver
                          ? "border-amber-500 bg-amber-50/70 shadow-sm dark:border-amber-400 dark:bg-amber-950/30"
                          : item.isVisible
                            ? "border-neutral-200 bg-white hover:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-950 dark:hover:border-neutral-600"
                            : "border-neutral-200/80 bg-neutral-50 opacity-75 dark:border-neutral-800/80 dark:bg-neutral-900/50"
                    }`}
                  >
                    {/* Drag Handle */}
                    <button
                      type="button"
                      className="cursor-grab active:cursor-grabbing text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 shrink-0"
                      title="Drag to reorder"
                      aria-label={`Drag ${col?.nameEn || "collection"} to reorder`}
                    >
                      <GripVertical size={16} />
                    </button>

                    {/* Position Badge */}
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-neutral-900 font-mono text-[11px] font-semibold text-white dark:bg-white dark:text-black">
                      {index + 1}
                    </span>

                    {/* Thumbnail */}
                    {col?.heroImageUrl ? (
                      <img
                        src={col.heroImageUrl}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded object-cover border border-neutral-200 dark:border-neutral-800"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded border border-neutral-200 bg-neutral-100 text-neutral-400 dark:border-neutral-800 dark:bg-neutral-900">
                        <Sparkles size={14} />
                      </div>
                    )}

                    {/* Collection Details */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-xs font-semibold text-neutral-900 dark:text-white">
                          {col?.nameEn || "Deleted collection"}
                        </p>
                        {!item.isVisible && (
                          <span className="shrink-0 rounded bg-neutral-200 px-1.5 py-0.5 text-[10px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                            Hidden
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-500 dark:text-neutral-400">
                        <span className="truncate font-mono">/{col?.slug || item.collectionId.slice(0, 8)}</span>
                        <span>·</span>
                        <span className={hasNoPublished ? "font-medium text-amber-600 dark:text-amber-400" : ""}>
                          {col ? `${col.publishedProducts} published` : "Missing"}
                        </span>
                        {hasNoPublished && (
                          <span className="inline-flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400">
                            <AlertCircle size={10} />
                            Needs ≥1 live product
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveItem(kind, index, index - 1)}
                        disabled={index === 0}
                        aria-label={`Move ${col?.nameEn || "collection"} up`}
                        title="Move up"
                        className="grid h-8 w-8 place-items-center rounded border border-transparent text-neutral-500 hover:border-neutral-200 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-25 dark:hover:border-neutral-700 dark:hover:bg-neutral-900 dark:hover:text-white"
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(kind, index, index + 1)}
                        disabled={index === items.length - 1}
                        aria-label={`Move ${col?.nameEn || "collection"} down`}
                        title="Move down"
                        className="grid h-8 w-8 place-items-center rounded border border-transparent text-neutral-500 hover:border-neutral-200 hover:bg-neutral-100 hover:text-neutral-900 disabled:opacity-25 dark:hover:border-neutral-700 dark:hover:bg-neutral-900 dark:hover:text-white"
                      >
                        <ArrowDown size={13} />
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.isVisible}
                        onClick={() => toggleItemVisibility(kind, item.collectionId)}
                        title={item.isVisible ? "Hide from homepage (keeps position)" : "Show on homepage"}
                        className={`inline-flex h-8 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                          item.isVisible
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-neutral-300 bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                        }`}
                      >
                        {item.isVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                        <span className="hidden sm:inline">{item.isVisible ? "Shown" : "Hidden"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(kind, item.collectionId)}
                        title="Remove from homepage list (does not delete collection)"
                        aria-label={`Remove ${col?.nameEn || "collection"} from ${title}`}
                        className="grid h-8 w-8 place-items-center rounded text-neutral-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Available Collections Pool */}
          <div className="mt-5 pt-4 border-t border-neutral-200 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Available Collections ({availableCollections.length})
              </span>
            </div>

            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="text"
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder={`Search collections to add to ${kind === "tabs" ? "tabs" : "sections"}...`}
                className="w-full rounded-lg border border-neutral-300 bg-white py-1.5 pl-8 pr-3 text-xs text-neutral-900 focus:border-neutral-600 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white"
              />
            </div>

            {availableCollections.length === 0 ? (
              <p className="py-3 text-center text-xs text-neutral-400">
                {searchValue.trim() ? "No matching collections available." : "All collections have already been added to this list."}
              </p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {availableCollections.map((col) => (
                  <div
                    key={col.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200/80 bg-neutral-50/70 px-3 py-2 dark:border-neutral-800 dark:bg-neutral-900/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-neutral-900 dark:text-white">
                        {col.nameEn}
                      </p>
                      <p className="truncate text-[11px] text-neutral-500 dark:text-neutral-400">
                        {col.publishedProducts}/{col.totalProducts} published
                        {col.publishedProducts === 0 ? " · Add products to go live" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addItem(kind, col.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-900 hover:bg-neutral-900 hover:text-white hover:border-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white dark:hover:bg-white dark:hover:text-black transition-colors"
                    >
                      <Plus size={12} />
                      <span>Add</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-xl border border-neutral-200 bg-white py-20 text-xs text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950">
        <Loader2 size={18} className="mr-2 animate-spin" />
        Loading homepage collection settings...
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center dark:border-rose-900/60 dark:bg-rose-950/30">
        <AlertCircle size={24} className="mx-auto mb-2 text-rose-500" />
        <p className="text-sm font-medium text-rose-800 dark:text-rose-200">{loadError}</p>
        <button
          type="button"
          onClick={() => void fetchData()}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-neutral-900 dark:text-rose-300"
        >
          <RefreshCw size={12} />
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Save Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-950 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-lg font-medium text-neutral-900 dark:text-white">
            Homepage Collection Management
          </h2>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
            Control which collections appear on the homepage, reorder them with drag-and-drop, and manage tabs and individual sections independently.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchData()}
            disabled={saving}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
          >
            <RefreshCw size={13} />
            <span>Refresh</span>
          </button>
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              disabled={saving}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-900"
            >
              <RotateCcw size={13} />
              <span>Discard</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || (!isDirty && savedConfig.isConfigured)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-black px-4 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            <span>{saving ? "Saving..." : savedConfig.isConfigured ? "Save Homepage Layout" : "Enable & Save Layout"}</span>
          </button>
        </div>
      </div>

      {/* Explicit Opt-in Notice */}
      <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          {savedConfig.isConfigured ? (
            <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" />
          )}
          <p>
            {savedConfig.isConfigured ? (
              <>
                <strong>Manual Homepage Control Active:</strong> New collections are <strong>not</strong> added to the homepage automatically. Only collections listed and set to <strong>Shown</strong> below appear on the storefront.
              </>
            ) : (
              <>
                <strong>Not configured yet:</strong> Currently the homepage uses legacy featured-collection display. Save this layout to switch to full manual control where new collections stay hidden until you add them here.
              </>
            )}
          </p>
        </div>
        {!savedConfig.isConfigured && draft.tabs.length === 0 && draft.sections.length === 0 && collections.some((c) => c.isFeatured) && (
          <button
            type="button"
            onClick={handleImportCurrentlyFeatured}
            className="shrink-0 rounded-md border border-amber-400 bg-white px-3 py-1.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-neutral-900 dark:text-amber-200"
          >
            Load Currently Featured ({collections.filter((c) => c.isFeatured).length})
          </button>
        )}
      </div>

      {isDirty && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
          You have unsaved changes. Click <strong>Save Homepage Layout</strong> to apply them to the storefront.
        </div>
      )}

      {/* Two Independent Management Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {renderPanel(
          "tabs",
          "Collection Tabs (Main Slider)",
          "Choose which collections appear as filter tabs inside the main Curated Picks carousel.",
          <Layers size={15} />,
          tabSearch,
          setTabSearch,
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={draft.showTabsBar}
                onChange={(e) => setDraft((prev) => ({ ...prev, showTabsBar: e.target.checked }))}
                className="h-4 w-4 rounded border-neutral-300 accent-black dark:accent-white"
              />
              <span>Show tabs bar on homepage</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-700 dark:text-neutral-300">
              <input
                type="checkbox"
                checked={draft.showAllTab}
                disabled={!draft.showTabsBar}
                onChange={(e) => setDraft((prev) => ({ ...prev, showAllTab: e.target.checked }))}
                className="h-4 w-4 rounded border-neutral-300 accent-black dark:accent-white disabled:opacity-40"
              />
              <span>Include “All Fragrances” tab</span>
            </label>
          </div>,
        )}

        {renderPanel(
          "sections",
          "Individual Collection Sections",
          "Choose which collections render as their own standalone product slider sections on the homepage.",
          <LayoutList size={15} />,
          sectionSearch,
          setSectionSearch,
        )}
      </div>
    </div>
  );
}
