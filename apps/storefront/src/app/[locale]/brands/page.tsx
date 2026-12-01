"use client";

import React, { useState, useEffect, useMemo, use } from "react";
import { Search, Loader2 } from "lucide-react";
import { muschioApi } from "../../../lib/api";
import { customerCopy } from "../../../lib/customer-copy";
import { BrandHouseCard } from "../../../components/BrandHouseCard";

interface LiveBrand {
  id: string;
  name: string;
  slug: string;
  type: string;
  logoUrl?: string | null;
}

export default function BrandsDirectoryPage(
  props: {
    params: Promise<{ locale: "en" | "ar" }>;
  }
) {
  const params = use(props.params);
  const { locale } = params;

  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const [brands, setBrands] = useState<LiveBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLetter, setSelectedLetter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let active = true;
    muschioApi.getBrands().then((data) => {
      if (!active) return;
      if (Array.isArray(data)) {
        setBrands(data);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const alphabet = useMemo(() => {
    const letters = new Set<string>();
    brands.forEach((b) => {
      const first = b.name.charAt(0).toUpperCase();
      if (first >= "A" && first <= "Z") letters.add(first);
    });
    return ["ALL", ...Array.from(letters).sort()];
  }, [brands]);

  const filtered = useMemo(() => {
    return brands.filter((brand) => {
      const firstLetter = brand.name.charAt(0).toUpperCase();
      if (selectedLetter !== "ALL" && firstLetter !== selectedLetter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!brand.name.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  }, [brands, selectedLetter, search]);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 md:py-10 space-y-6">
      {/* Header */}
      <div className="pb-5 border-b border-luxury-border flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-luxury-text font-normal">
            {c("Explore the Houses", "استكشف دور العطور")}
          </h1>
        </div>
        <div className="text-xs text-luxury-muted">
          <span className="font-medium text-luxury-text">{filtered.length}</span>{" "}
          {c("Brands", "علامة تجارية")}
        </div>
      </div>

      {/* A-Z Directory & Search Toolbar */}
      <div className="flex flex-col md:flex-row items-center justify-between gap-4 py-3 border-b border-luxury-border">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar w-full md:w-auto pb-1 md:pb-0">
          {alphabet.map((letter) => (
            <button
              key={letter}
              type="button"
              onClick={() => setSelectedLetter(letter)}
              className={`min-w-[32px] h-8 px-2 text-xs font-sans transition-colors ${
                selectedLetter === letter
                  ? "bg-luxury-text text-luxury-canvas font-medium"
                  : "text-luxury-muted hover:text-luxury-text hover:bg-luxury-surface2"
              }`}
            >
              {letter === "ALL" ? c("All", "الكل") : letter}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={c("Search brands…", "ابحث عن علامة…")}
            className="w-full h-9 ps-8 pe-3 text-xs bg-luxury-surface border border-luxury-border text-luxury-text focus:outline-none focus:border-luxury-borderBold"
          />
          <Search size={14} className="absolute start-2.5 top-1/2 -translate-y-1/2 text-luxury-muted" />
        </div>
      </div>

      {/* Brands Grid: 2 per row on mobile, 5 per row on desktop */}
      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center text-xs text-luxury-muted space-y-3">
          <Loader2 size={24} className="animate-spin text-accent" />
          <span>{c("Loading brands…", "جاري تحميل العلامات التجارية…")}</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center text-xs text-luxury-muted">
          {c("No brands found matching your search.", "لم يتم العثور على علامات تجارية مطابقة للبحث.")}
        </div>
      ) : (
        <ul
          aria-label={c("Brands directory", "دليل العلامات التجارية")}
          className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5"
        >
          {filtered.map((brand) => (
            <li key={brand.slug} className="min-w-0">
              <BrandHouseCard
                slug={brand.slug}
                name={brand.name}
                logoUrl={brand.logoUrl}
                ariaLabel={c(`Explore ${brand.name}`, `اكتشف ${brand.name}`)}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
