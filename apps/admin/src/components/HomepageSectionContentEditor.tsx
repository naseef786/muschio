import React, { useState } from "react";
import { MediaUploadField } from "./MediaUploadField";

export interface TrustItemDraft {
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
}

export interface StripItemDraft {
  labelEn: string;
  labelAr: string;
  url: string;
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

const inputCls =
  "w-full rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white";
const labelCls = "space-y-1 text-xs";
const labelTextCls = "font-medium text-neutral-700 dark:text-neutral-300";

const SPLIT_SECTIONS = new Set(["HERO_BANNER", "DISCOVERY_SETS", "JOURNAL_FEATURE"]);
const STYLED_SECTIONS = new Set([
  "HERO_BANNER",
  "DISCOVERY_SETS",
  "JOURNAL_FEATURE",
  "TRUST_INDICATORS",
  "DISCOVERY_STRIP",
]);
const CTA_SECTIONS = new Set([
  "HERO_BANNER",
  "FEATURED_PRODUCTS",
  "HOUSES_GRID",
  "NOTES_GRID",
  "SCENT_PROFILES",
  "DISCOVER_SCENT",
  "CUSTOM_BANNER",
  "DISCOVERY_SETS",
  "JOURNAL_FEATURE",
]);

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
  const initialConfig = (section.config && typeof section.config === "object"
    ? section.config
    : {}) as Record<string, any>;

  const type = section.sectionType;
  const isTrust = type === "TRUST_INDICATORS";
  const isStrip = type === "DISCOVERY_STRIP";
  const isDiscoverySets = type === "DISCOVERY_SETS";
  const isJournal = type === "JOURNAL_FEATURE";
  const isHero = type === "HERO_BANNER";
  const isCollections = type === "FEATURED_PRODUCTS";
  const isNotes = type === "NOTES_GRID" || type === "SCENT_PROFILES" || type === "DISCOVER_SCENT";
  const hasSplit = SPLIT_SECTIONS.has(type);
  const hasStyling = STYLED_SECTIONS.has(type);
  const hasCta = CTA_SECTIONS.has(type);

  const [titleEn, setTitleEn] = useState(section.titleEn || "");
  const [titleAr, setTitleAr] = useState(section.titleAr || "");
  const [subtitleEn, setSubtitleEn] = useState(section.subtitleEn || "");
  const [subtitleAr, setSubtitleAr] = useState(section.subtitleAr || "");
  const [eyebrowEn, setEyebrowEn] = useState(String(initialConfig.eyebrowEn || ""));
  const [eyebrowAr, setEyebrowAr] = useState(String(initialConfig.eyebrowAr || ""));
  const [imageUrl, setImageUrl] = useState(String(initialConfig.imageUrl || ""));

  const [ctaTextEn, setCtaTextEn] = useState(String(initialConfig.ctaTextEn || ""));
  const [ctaTextAr, setCtaTextAr] = useState(String(initialConfig.ctaTextAr || ""));
  const [ctaUrl, setCtaUrl] = useState(String(initialConfig.ctaUrl || ""));
  const [ctaStyle, setCtaStyle] = useState(String(initialConfig.ctaStyle || (isJournal ? "LINK" : "SOLID")));
  const [ctaIcon, setCtaIcon] = useState(String(initialConfig.ctaIcon || "ARROW_RIGHT"));

  const [secondaryCtaTextEn, setSecondaryCtaTextEn] = useState(String(initialConfig.secondaryCtaTextEn || ""));
  const [secondaryCtaTextAr, setSecondaryCtaTextAr] = useState(String(initialConfig.secondaryCtaTextAr || ""));
  const [secondaryCtaUrl, setSecondaryCtaUrl] = useState(String(initialConfig.secondaryCtaUrl || ""));

  const [essayCtaTextEn, setEssayCtaTextEn] = useState(String(initialConfig.essayCtaTextEn || ""));
  const [essayCtaTextAr, setEssayCtaTextAr] = useState(String(initialConfig.essayCtaTextAr || ""));

  const [surfaceTone, setSurfaceTone] = useState(String(initialConfig.surfaceTone || "MUTED"));
  const [borderRadius, setBorderRadius] = useState(String(initialConfig.borderRadius || (isHero ? "MD" : "LG")));
  const [showBorder, setShowBorder] = useState(initialConfig.showBorder !== false);
  const [splitRatio, setSplitRatio] = useState(String(initialConfig.splitRatio || "50_50"));
  const [imagePosition, setImagePosition] = useState(
    String(initialConfig.imagePosition || (isDiscoverySets ? "LEFT" : "RIGHT")),
  );

  const [showPrice, setShowPrice] = useState(initialConfig.showPrice !== false);
  const [showSampleCount, setShowSampleCount] = useState(initialConfig.showSampleCount !== false);
  const [showVoucherNote, setShowVoucherNote] = useState(initialConfig.showVoucherNote !== false);
  const [showProfileHints, setShowProfileHints] = useState(initialConfig.showProfileHints !== false);
  const [maxItems, setMaxItems] = useState(
    typeof initialConfig.maxItems === "number" ? initialConfig.maxItems : 6,
  );

  const [trustItems, setTrustItems] = useState<TrustItemDraft[]>(() =>
    isTrust && Array.isArray(initialConfig.items)
      ? initialConfig.items.map((item: any) => ({
          titleEn: String(item?.titleEn || ""),
          titleAr: String(item?.titleAr || ""),
          descriptionEn: String(item?.descriptionEn || ""),
          descriptionAr: String(item?.descriptionAr || ""),
        }))
      : [],
  );

  const [stripItems, setStripItems] = useState<StripItemDraft[]>(() =>
    isStrip && Array.isArray(initialConfig.items)
      ? initialConfig.items.map((item: any) => ({
          labelEn: String(item?.labelEn || ""),
          labelAr: String(item?.labelAr || ""),
          url: String(item?.url || ""),
        }))
      : [],
  );

  const setOptString = (obj: Record<string, any>, key: string, value: string) => {
    const trimmed = value.trim();
    if (trimmed) obj[key] = trimmed;
    else delete obj[key];
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextConfig: Record<string, any> = { ...initialConfig };

    setOptString(nextConfig, "eyebrowEn", eyebrowEn);
    setOptString(nextConfig, "eyebrowAr", eyebrowAr);

    if (isDiscoverySets) {
      setOptString(nextConfig, "imageUrl", imageUrl);
      nextConfig.showPrice = showPrice;
      nextConfig.showSampleCount = showSampleCount;
      nextConfig.showVoucherNote = showVoucherNote;
    }

    if (hasCta) {
      setOptString(nextConfig, "ctaTextEn", ctaTextEn);
      setOptString(nextConfig, "ctaTextAr", ctaTextAr);
      setOptString(nextConfig, "ctaUrl", ctaUrl);
      nextConfig.ctaIcon = ctaIcon;
      if (isDiscoverySets || isJournal) {
        nextConfig.ctaStyle = ctaStyle;
      }
    }

    if (isHero) {
      setOptString(nextConfig, "secondaryCtaTextEn", secondaryCtaTextEn);
      setOptString(nextConfig, "secondaryCtaTextAr", secondaryCtaTextAr);
      setOptString(nextConfig, "secondaryCtaUrl", secondaryCtaUrl);
    }

    if (isJournal) {
      setOptString(nextConfig, "essayCtaTextEn", essayCtaTextEn);
      setOptString(nextConfig, "essayCtaTextAr", essayCtaTextAr);
    }

    if (hasStyling) {
      nextConfig.surfaceTone = surfaceTone;
      nextConfig.borderRadius = borderRadius;
      nextConfig.showBorder = showBorder;
    }

    if (hasSplit) {
      nextConfig.splitRatio = splitRatio;
      nextConfig.imagePosition = imagePosition;
    }

    if (isCollections) {
      nextConfig.maxItems = Math.min(12, Math.max(1, Math.trunc(Number(maxItems) || 6)));
    }

    if (isNotes) {
      nextConfig.showProfileHints = showProfileHints;
    }

    if (isTrust) {
      nextConfig.items = trustItems
        .filter((item) => item.titleEn.trim() || item.titleAr.trim())
        .map((item) => ({
          titleEn: item.titleEn.trim(),
          titleAr: item.titleAr.trim(),
          descriptionEn: item.descriptionEn.trim(),
          descriptionAr: item.descriptionAr.trim(),
        }));
    }

    if (isStrip) {
      nextConfig.items = stripItems
        .filter((item) => (item.labelEn.trim() || item.labelAr.trim()) && item.url.trim())
        .map((item) => ({
          labelEn: item.labelEn.trim(),
          labelAr: item.labelAr.trim(),
          url: item.url.trim(),
        }));
    }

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
      className="mb-3 rounded-lg border border-neutral-200 bg-neutral-50 p-4 space-y-4 dark:border-neutral-800 dark:bg-neutral-900/50"
    >
      {/* 1. Core Copy */}
      <div className="space-y-2">
        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
          Section Content
        </h4>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className={labelCls}>
            <span className={labelTextCls}>Eyebrow (EN)</span>
            <input value={eyebrowEn} onChange={(e) => setEyebrowEn(e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            <span className={labelTextCls}>Eyebrow (AR)</span>
            <input dir="rtl" value={eyebrowAr} onChange={(e) => setEyebrowAr(e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            <span className={labelTextCls}>Title (EN)</span>
            <input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            <span className={labelTextCls}>Title (AR)</span>
            <input dir="rtl" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            <span className={labelTextCls}>Subtitle (EN)</span>
            <input value={subtitleEn} onChange={(e) => setSubtitleEn(e.target.value)} className={inputCls} />
          </label>
          <label className={labelCls}>
            <span className={labelTextCls}>Subtitle (AR)</span>
            <input dir="rtl" value={subtitleAr} onChange={(e) => setSubtitleAr(e.target.value)} className={inputCls} />
          </label>
        </div>
      </div>

      {/* 2. Button / Link Controls */}
      {hasCta && (
        <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Action Button / Link
          </h4>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={labelCls}>
              <span className={labelTextCls}>{isJournal ? "Header Link Text (EN)" : "Button / Link Text (EN)"}</span>
              <input value={ctaTextEn} onChange={(e) => setCtaTextEn(e.target.value)} className={inputCls} />
            </label>
            <label className={labelCls}>
              <span className={labelTextCls}>{isJournal ? "Header Link Text (AR)" : "Button / Link Text (AR)"}</span>
              <input dir="rtl" value={ctaTextAr} onChange={(e) => setCtaTextAr(e.target.value)} className={inputCls} />
            </label>
            <label className={labelCls}>
              <span className={labelTextCls}>Link URL</span>
              <input
                value={ctaUrl}
                onChange={(e) => setCtaUrl(e.target.value)}
                placeholder={isDiscoverySets ? "/discover/sets" : isJournal ? "/journal" : "/shop"}
                className={inputCls}
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(isDiscoverySets || isJournal) && (
                <label className={labelCls}>
                  <span className={labelTextCls}>Button Style</span>
                  <select value={ctaStyle} onChange={(e) => setCtaStyle(e.target.value)} className={inputCls}>
                    <option value="SOLID">Solid</option>
                    <option value="OUTLINE">Outline</option>
                    <option value="LINK">Text Link</option>
                  </select>
                </label>
              )}
              <label className={labelCls}>
                <span className={labelTextCls}>Arrow Icon</span>
                <select value={ctaIcon} onChange={(e) => setCtaIcon(e.target.value)} className={inputCls}>
                  <option value="ARROW_RIGHT">Right (Internal)</option>
                  <option value="ARROW_UP_RIGHT">Diagonal</option>
                  <option value="NONE">None</option>
                </select>
              </label>
            </div>
          </div>

          {isHero && (
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
              <label className={labelCls}>
                <span className={labelTextCls}>Secondary Link (EN)</span>
                <input value={secondaryCtaTextEn} onChange={(e) => setSecondaryCtaTextEn(e.target.value)} className={inputCls} />
              </label>
              <label className={labelCls}>
                <span className={labelTextCls}>Secondary Link (AR)</span>
                <input dir="rtl" value={secondaryCtaTextAr} onChange={(e) => setSecondaryCtaTextAr(e.target.value)} className={inputCls} />
              </label>
              <label className={labelCls}>
                <span className={labelTextCls}>Secondary URL</span>
                <input value={secondaryCtaUrl} onChange={(e) => setSecondaryCtaUrl(e.target.value)} placeholder="/shop" className={inputCls} />
              </label>
            </div>
          )}

          {isJournal && (
            <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
              <label className={labelCls}>
                <span className={labelTextCls}>Article Link Text (EN)</span>
                <input value={essayCtaTextEn} onChange={(e) => setEssayCtaTextEn(e.target.value)} placeholder="Read Article" className={inputCls} />
              </label>
              <label className={labelCls}>
                <span className={labelTextCls}>Article Link Text (AR)</span>
                <input dir="rtl" value={essayCtaTextAr} onChange={(e) => setEssayCtaTextAr(e.target.value)} placeholder="اقرأ المقال" className={inputCls} />
              </label>
            </div>
          )}
        </div>
      )}

      {/* 3. Section Image (Discovery Sets) */}
      {isDiscoverySets && (
        <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <MediaUploadField
            label="Section Image (Optional — overrides product cover)"
            value={imageUrl}
            onChange={setImageUrl}
            folder="muschio/sections"
            hint="Upload to Cloudinary or paste a URL"
          />
        </div>
      )}

      {/* 4. Visual Layout & Card Styling */}
      {hasStyling && (
        <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
            Layout &amp; Appearance
          </h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className={labelCls}>
              <span className={labelTextCls}>Surface</span>
              <select value={surfaceTone} onChange={(e) => setSurfaceTone(e.target.value)} className={inputCls}>
                <option value="DEFAULT">Canvas</option>
                <option value="MUTED">Muted Card</option>
                <option value="LIGHT">Light</option>
                <option value="DARK">Dark</option>
              </select>
            </label>
            <label className={labelCls}>
              <span className={labelTextCls}>Corner Radius</span>
              <select value={borderRadius} onChange={(e) => setBorderRadius(e.target.value)} className={inputCls}>
                <option value="NONE">Sharp (0px)</option>
                <option value="SM">Small</option>
                <option value="MD">Medium</option>
                <option value="LG">Large</option>
                <option value="XL">Extra Large</option>
              </select>
            </label>
            <label className="flex min-h-9 items-center justify-between gap-2 self-end rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950">
              <span className={labelTextCls}>Show Border</span>
              <input type="checkbox" checked={showBorder} onChange={(e) => setShowBorder(e.target.checked)} />
            </label>
            {hasSplit && (
              <>
                <label className={labelCls}>
                  <span className={labelTextCls}>Image / Text Split</span>
                  <select value={splitRatio} onChange={(e) => setSplitRatio(e.target.value)} className={inputCls}>
                    <option value="50_50">50 / 50 Balanced</option>
                    <option value="40_60">40 / 60 Narrow Image</option>
                    <option value="60_40">60 / 40 Wide Image</option>
                  </select>
                </label>
                <label className={labelCls}>
                  <span className={labelTextCls}>Image Position</span>
                  <select value={imagePosition} onChange={(e) => setImagePosition(e.target.value)} className={inputCls}>
                    <option value="LEFT">Left</option>
                    <option value="RIGHT">Right</option>
                  </select>
                </label>
              </>
            )}
          </div>
        </div>
      )}

      {/* 5. Section-Specific Options */}
      {isDiscoverySets && (
        <div className="flex flex-wrap gap-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <label className="flex items-center gap-2 rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950">
            <input type="checkbox" checked={showPrice} onChange={(e) => setShowPrice(e.target.checked)} />
            <span className={labelTextCls}>Show Price</span>
          </label>
          <label className="flex items-center gap-2 rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950">
            <input type="checkbox" checked={showSampleCount} onChange={(e) => setShowSampleCount(e.target.checked)} />
            <span className={labelTextCls}>Show Sample Count</span>
          </label>
          <label className="flex items-center gap-2 rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950">
            <input type="checkbox" checked={showVoucherNote} onChange={(e) => setShowVoucherNote(e.target.checked)} />
            <span className={labelTextCls}>Show Voucher Note</span>
          </label>
        </div>
      )}

      {isCollections && (
        <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <label className="inline-flex items-center gap-3 text-xs">
            <span className={labelTextCls}>Max Collections Displayed</span>
            <input
              type="number"
              min={1}
              max={12}
              value={maxItems}
              onChange={(e) => setMaxItems(Number(e.target.value) || 6)}
              className="w-20 rounded border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950"
            />
          </label>
        </div>
      )}

      {isNotes && (
        <div className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <label className="inline-flex items-center gap-2 rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-950">
            <input type="checkbox" checked={showProfileHints} onChange={(e) => setShowProfileHints(e.target.checked)} />
            <span className={labelTextCls}>Show short description hint under scent names</span>
          </label>
        </div>
      )}

      {isStrip && (
        <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <div className="flex items-center justify-between">
            <span className={labelTextCls}>Quick Links (up to 12)</span>
            {stripItems.length < 12 && (
              <button
                type="button"
                onClick={() => setStripItems([...stripItems, { labelEn: "", labelAr: "", url: "" }])}
                className="rounded border border-neutral-300 px-2 py-1 text-[11px] font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                + Add Link
              </button>
            )}
          </div>
          {stripItems.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded border border-neutral-200 bg-white p-2.5 sm:grid-cols-3 dark:border-neutral-800 dark:bg-neutral-950"
            >
              <input
                placeholder="Label (EN)"
                value={item.labelEn}
                onChange={(e) =>
                  setStripItems(stripItems.map((it, i) => (i === idx ? { ...it, labelEn: e.target.value } : it)))
                }
                className={inputCls}
              />
              <input
                dir="rtl"
                placeholder="التسمية (AR)"
                value={item.labelAr}
                onChange={(e) =>
                  setStripItems(stripItems.map((it, i) => (i === idx ? { ...it, labelAr: e.target.value } : it)))
                }
                className={inputCls}
              />
              <div className="flex gap-2">
                <input
                  placeholder="/shop?..."
                  value={item.url}
                  onChange={(e) =>
                    setStripItems(stripItems.map((it, i) => (i === idx ? { ...it, url: e.target.value } : it)))
                  }
                  className={`flex-1 ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => setStripItems(stripItems.filter((_, i) => i !== idx))}
                  className="rounded border border-neutral-300 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 dark:border-neutral-700"
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {isTrust && (
        <div className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <div className="flex items-center justify-between">
            <span className={labelTextCls}>Trust Items (up to 4)</span>
            {trustItems.length < 4 && (
              <button
                type="button"
                onClick={() =>
                  setTrustItems([
                    ...trustItems,
                    { titleEn: "", titleAr: "", descriptionEn: "", descriptionAr: "" },
                  ])
                }
                className="rounded border border-neutral-300 px-2 py-1 text-[11px] font-medium hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                + Add Item
              </button>
            )}
          </div>
          {trustItems.map((item, idx) => (
            <div
              key={idx}
              className="grid grid-cols-1 gap-2 rounded border border-neutral-200 bg-white p-2.5 sm:grid-cols-2 dark:border-neutral-800 dark:bg-neutral-950"
            >
              <input
                placeholder="Item Title (EN)"
                value={item.titleEn}
                onChange={(e) =>
                  setTrustItems(trustItems.map((it, i) => (i === idx ? { ...it, titleEn: e.target.value } : it)))
                }
                className={inputCls}
              />
              <input
                dir="rtl"
                placeholder="العنوان (AR)"
                value={item.titleAr}
                onChange={(e) =>
                  setTrustItems(trustItems.map((it, i) => (i === idx ? { ...it, titleAr: e.target.value } : it)))
                }
                className={inputCls}
              />
              <input
                placeholder="Description (EN)"
                value={item.descriptionEn}
                onChange={(e) =>
                  setTrustItems(trustItems.map((it, i) => (i === idx ? { ...it, descriptionEn: e.target.value } : it)))
                }
                className={inputCls}
              />
              <div className="flex gap-2">
                <input
                  dir="rtl"
                  placeholder="الوصف (AR)"
                  value={item.descriptionAr}
                  onChange={(e) =>
                    setTrustItems(trustItems.map((it, i) => (i === idx ? { ...it, descriptionAr: e.target.value } : it)))
                  }
                  className={`flex-1 ${inputCls}`}
                />
                <button
                  type="button"
                  onClick={() => setTrustItems(trustItems.filter((_, i) => i !== idx))}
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
