import React, { useState } from "react";

export interface TrustItemDraft {
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
}

export interface EditableSectionContent {
  sectionType: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  isVisible: boolean;
  config: Record<string, any>;
}

export function HomepageSectionContentEditor({
  section,
  saving,
  onSave,
  onCancel,
}: {
  section: {
    sectionType: string;
    titleEn?: string | null;
    titleAr?: string | null;
    subtitleEn?: string | null;
    subtitleAr?: string | null;
    isVisible: boolean;
    config?: Record<string, any> | null;
  };
  saving: boolean;
  onSave: (draft: EditableSectionContent) => Promise<void>;
  onCancel: () => void;
}) {
  const initialConfig = (section.config && typeof section.config === "object" ? section.config : {}) as Record<string, any>;
  const isTrust = section.sectionType === "TRUST_INDICATORS";

  const [titleEn, setTitleEn] = useState(section.titleEn || "");
  const [titleAr, setTitleAr] = useState(section.titleAr || "");
  const [subtitleEn, setSubtitleEn] = useState(section.subtitleEn || "");
  const [subtitleAr, setSubtitleAr] = useState(section.subtitleAr || "");
  const [eyebrowEn, setEyebrowEn] = useState(String(initialConfig.eyebrowEn || ""));
  const [eyebrowAr, setEyebrowAr] = useState(String(initialConfig.eyebrowAr || ""));
  const [imageUrl, setImageUrl] = useState(String(initialConfig.imageUrl || ""));
  const [items, setItems] = useState<TrustItemDraft[]>(() =>
    Array.isArray(initialConfig.items)
      ? initialConfig.items.map((item: any) => ({
          titleEn: String(item?.titleEn || ""),
          titleAr: String(item?.titleAr || ""),
          descriptionEn: String(item?.descriptionEn || ""),
          descriptionAr: String(item?.descriptionAr || ""),
        }))
      : [],
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextConfig: Record<string, any> = {
      ...initialConfig,
      ...(eyebrowEn.trim() ? { eyebrowEn: eyebrowEn.trim() } : { eyebrowEn: undefined }),
      ...(eyebrowAr.trim() ? { eyebrowAr: eyebrowAr.trim() } : { eyebrowAr: undefined }),
      ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : { imageUrl: undefined }),
      ...(isTrust
        ? {
            items: items.filter((item) => item.titleEn.trim() || item.titleAr.trim()),
          }
        : {}),
    };
    await onSave({
      sectionType: section.sectionType,
      titleEn: titleEn.trim(),
      titleAr: titleAr.trim(),
      subtitleEn: subtitleEn.trim(),
      subtitleAr: subtitleAr.trim(),
      isVisible: section.isVisible,
      config: nextConfig,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mb-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-3 dark:border-neutral-800 dark:bg-neutral-900/50"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Title (EN)</span>
          <input
            value={titleEn}
            onChange={(e) => setTitleEn(e.target.value)}
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Title (AR)</span>
          <input
            dir="rtl"
            value={titleAr}
            onChange={(e) => setTitleAr(e.target.value)}
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Subtitle (EN)</span>
          <input
            value={subtitleEn}
            onChange={(e) => setSubtitleEn(e.target.value)}
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Subtitle (AR)</span>
          <input
            dir="rtl"
            value={subtitleAr}
            onChange={(e) => setSubtitleAr(e.target.value)}
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Eyebrow (EN)</span>
          <input
            value={eyebrowEn}
            onChange={(e) => setEyebrowEn(e.target.value)}
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Eyebrow (AR)</span>
          <input
            dir="rtl"
            value={eyebrowAr}
            onChange={(e) => setEyebrowAr(e.target.value)}
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
      </div>

      {section.sectionType === "DISCOVERY_SETS" && (
        <label className="block space-y-1 text-xs">
          <span className="font-medium text-neutral-700 dark:text-neutral-300">Section Image URL (optional)</span>
          <input
            value={imageUrl}
            onChange={(e) => setImageUrl(e.target.value)}
            placeholder="/product-placeholder.svg or https://..."
            className="w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
          />
        </label>
      )}

      {isTrust && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              Trust Items (up to 4)
            </span>
            {items.length < 4 && (
              <button
                type="button"
                onClick={() =>
                  setItems([
                    ...items,
                    { titleEn: "", titleAr: "", descriptionEn: "", descriptionAr: "" },
                  ])
                }
                className="rounded border border-neutral-300 px-2 py-1 text-[11px] font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                + Add Item
              </button>
            )}
          </div>
          {items.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded border border-neutral-200 bg-white p-2.5 sm:grid-cols-2 dark:border-neutral-800 dark:bg-neutral-950"
            >
              <input
                placeholder="Item Title (EN)"
                value={item.titleEn}
                onChange={(e) =>
                  setItems(items.map((it, i) => (i === idx ? { ...it, titleEn: e.target.value } : it)))
                }
                className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
              />
              <input
                dir="rtl"
                placeholder="العنوان (AR)"
                value={item.titleAr}
                onChange={(e) =>
                  setItems(items.map((it, i) => (i === idx ? { ...it, titleAr: e.target.value } : it)))
                }
                className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
              />
              <input
                placeholder="Description (EN)"
                value={item.descriptionEn}
                onChange={(e) =>
                  setItems(items.map((it, i) => (i === idx ? { ...it, descriptionEn: e.target.value } : it)))
                }
                className="rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
              />
              <div className="flex gap-2">
                <input
                  dir="rtl"
                  placeholder="الوصف (AR)"
                  value={item.descriptionAr}
                  onChange={(e) =>
                    setItems(items.map((it, i) => (i === idx ? { ...it, descriptionAr: e.target.value } : it)))
                  }
                  className="flex-1 rounded border border-neutral-300 px-2 py-1 text-xs dark:border-neutral-700 dark:bg-neutral-900"
                />
                <button
                  type="button"
                  onClick={() => setItems(items.filter((_, i) => i !== idx))}
                  className="rounded border border-neutral-300 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 dark:border-neutral-700"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded border border-neutral-300 px-3 py-1.5 text-xs font-medium dark:border-neutral-700"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="rounded bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 dark:bg-white dark:text-neutral-900"
        >
          {saving ? "Saving…" : "Save Section"}
        </button>
      </div>
    </form>
  );
}
