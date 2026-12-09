import { useState } from "react";
import type { HeroSectionConfig, HousesSectionConfig } from "@muschio/types";

export interface EditableCarouselSection {
  id: string;
  sectionType: string;
  titleEn: string;
  titleAr: string;
  sortOrder: number;
  isVisible: boolean;
  config?: HeroSectionConfig | HousesSectionConfig | null;
}

const fieldClass = "min-h-10 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-neutral-700 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-white";

export function HomepageCarouselSettings({ section, brands, saving, onSave, onCancel }: {
  section: EditableCarouselSection;
  brands: { name: string; slug: string }[];
  saving: boolean;
  onSave: (section: EditableCarouselSection) => Promise<void>;
  onCancel: () => void;
}) {
  const isHouses = section.sectionType === "HOUSES_GRID";
  const [draft, setDraft] = useState<EditableCarouselSection>(() => ({ ...section, config: { ...section.config } }));
  const config = (draft.config || {}) as HousesSectionConfig;
  const selected = config.brandSlugs || [];
  const setConfig = (next: Partial<HousesSectionConfig>) => setDraft((current) => ({
    ...current, config: { ...current.config, ...next },
  }));
  const moveBrand = (index: number, step: -1 | 1) => {
    const next = [...selected];
    const other = index + step;
    if (other < 0 || other >= next.length) return;
    [next[index], next[other]] = [next[other]!, next[index]!];
    setConfig({ brandSlugs: next });
  };

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900/60">
      <div>
        <h4 className="text-sm font-semibold text-neutral-900 dark:text-white">{isHouses ? "Brand collection settings" : "Hero slider settings"}</h4>
        <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">Changes appear on the homepage after saving.</p>
      </div>
      <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 dark:border-neutral-700 dark:bg-neutral-950">
        <span className="text-sm font-medium text-neutral-900 dark:text-white">Show section on homepage</span>
        <input type="checkbox" checked={draft.isVisible} onChange={(event) => setDraft({ ...draft, isVisible: event.target.checked })} className="size-4 accent-[#46513B]" />
      </label>
      {isHouses && <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">Heading (English)
          <input className={fieldClass} value={draft.titleEn || ""} onChange={(event) => setDraft({ ...draft, titleEn: event.target.value })} />
        </label>
        <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">Heading (Arabic)
          <input dir="rtl" className={fieldClass} value={draft.titleAr || ""} onChange={(event) => setDraft({ ...draft, titleAr: event.target.value })} />
        </label>
      </div>}
      {isHouses ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 dark:border-neutral-700 dark:bg-neutral-950">
            <span className="text-sm font-medium text-neutral-900 dark:text-white">Continuous marquee</span>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">Always active</span>
          </div>
          <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">Marquee pace
            <select className={fieldClass} value={config.intervalMs || 5000}
              onChange={(event) => setConfig({ intervalMs: Number(event.target.value), autoplay: true })}>
              <option value={3000}>Brisk (3s / card)</option>
              <option value={4000}>Smooth (4s / card)</option>
              <option value={5000}>Balanced (5s / card)</option>
              <option value={6000}>Relaxed (6s / card)</option>
              <option value={8000}>Slow (8s / card)</option>
            </select>
          </label>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 dark:border-neutral-700 dark:bg-neutral-950">
            <span className="text-sm font-medium text-neutral-900 dark:text-white">Auto advance</span>
            <input type="checkbox" checked={config.autoplay !== false} onChange={(event) => setConfig({ autoplay: event.target.checked })} className="size-4 accent-[#46513B]" />
          </label>
          <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">Time between slides
            <select className={fieldClass} value={config.intervalMs || 5000} disabled={config.autoplay === false}
              onChange={(event) => setConfig({ intervalMs: Number(event.target.value) })}>
              {[3000, 4000, 5000, 6000, 8000, 10000, 12000].map((ms) => <option key={ms} value={ms}>{ms / 1000} seconds</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300 sm:col-span-2">Carousel layout style
            <select className={fieldClass} value={(config as HeroSectionConfig).carouselMode || "PEEK_CARDS"}
              onChange={(event) => setConfig({ carouselMode: event.target.value as HeroSectionConfig["carouselMode"] } as Partial<HousesSectionConfig>)}>
              <option value="PEEK_CARDS">App peek cards (Talabat style — card + next banner peek)</option>
              <option value="FULL_SLIDE">Full-width single banner slide</option>
            </select>
          </label>
        </div>
      )}
      {isHouses && <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">Card size
            <select className={fieldClass} value={config.cardSize || "BALANCED"} onChange={(event) => setConfig({ cardSize: event.target.value as HousesSectionConfig["cardSize"] })}>
              <option value="COMPACT">Compact</option><option value="BALANCED">Balanced</option><option value="SPACIOUS">Spacious</option>
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-neutral-700 dark:text-neutral-300">Card style
            <select className={fieldClass} value={config.cardStyle || "GLASS"} onChange={(event) => setConfig({ cardStyle: event.target.value as HousesSectionConfig["cardStyle"] })}>
              <option value="GLASS">Soft glass</option><option value="OUTLINE">Fine outline</option><option value="MINIMAL">Minimal</option>
            </select>
          </label>
          <label className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-white px-3 dark:border-neutral-700 dark:bg-neutral-950 sm:self-end">
            <span className="text-sm font-medium text-neutral-900 dark:text-white">Show “View all brands”</span>
            <input type="checkbox" checked={config.showViewAll !== false} onChange={(event) => setConfig({ showViewAll: event.target.checked })} className="size-4 accent-[#46513B]" />
          </label>
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200">Priority brand order</span>
            <button type="button" onClick={() => setConfig({ brandSlugs: [] })} className="text-xs underline underline-offset-2 text-neutral-600 dark:text-neutral-300">Use alphabetical order</button>
          </div>
          <p className="text-xs text-neutral-600 dark:text-neutral-400">All brands run continuously in the marquee. Optionally pin priority brands to appear first.</p>
          <select aria-label="Add brand to homepage" className={fieldClass} value="" onChange={(event) => {
            if (event.target.value) setConfig({ brandSlugs: [...selected, event.target.value] });
          }}>
            <option value="">Add a brand…</option>
            {brands.filter((brand) => !selected.includes(brand.slug)).map((brand) => <option key={brand.slug} value={brand.slug}>{brand.name}</option>)}
          </select>
          {selected.length > 0 && <ol className="max-h-52 space-y-1 overflow-y-auto">
            {selected.map((slug, index) => <li key={slug} className="flex min-h-10 items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 text-sm dark:border-neutral-700 dark:bg-neutral-950">
              <span className="w-5 text-xs text-neutral-500">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate text-neutral-900 dark:text-white">{brands.find((brand) => brand.slug === slug)?.name || slug}</span>
              <button type="button" aria-label={`Move ${slug} up`} disabled={index === 0} onClick={() => moveBrand(index, -1)} className="px-1 disabled:opacity-30">↑</button>
              <button type="button" aria-label={`Move ${slug} down`} disabled={index === selected.length - 1} onClick={() => moveBrand(index, 1)} className="px-1 disabled:opacity-30">↓</button>
              <button type="button" aria-label={`Remove ${slug}`} onClick={() => setConfig({ brandSlugs: selected.filter((item) => item !== slug) })} className="px-1 text-neutral-500 hover:text-rose-600">×</button>
            </li>)}
          </ol>}
        </div>
      </>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={saving} className="min-h-10 rounded-lg border border-neutral-300 px-4 text-sm text-neutral-700 dark:border-neutral-700 dark:text-neutral-200">Cancel</button>
        <button type="button" onClick={() => void onSave(draft)} disabled={saving} className="min-h-10 rounded-lg bg-[#46513B] px-4 text-sm font-medium text-white disabled:opacity-50">{saving ? "Saving…" : "Save settings"}</button>
      </div>
    </div>
  );
}
