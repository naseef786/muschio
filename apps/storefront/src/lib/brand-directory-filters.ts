type Label = { nameEn: string; nameAr: string };
type ScentStyle = Label & { slug: string };

export type BrandDirectoryProduct = Label & {
  concentration: string;
  profiles: ScentStyle[];
};

export const brandConcentrations: Record<string, Label> = {
  EAU_DE_PARFUM: { nameEn: "Eau de parfum", nameAr: "أو دو بارفان" },
  EXTRAIT_DE_PARFUM: { nameEn: "Perfume extract", nameAr: "خلاصة عطر" },
  EAU_DE_TOILETTE: { nameEn: "Eau de toilette", nameAr: "أو دو تواليت" },
  EAU_DE_COLOGNE: { nameEn: "Eau de cologne", nameAr: "أو دو كولونيا" },
  PARFUM_OIL: { nameEn: "Perfume oil", nameAr: "زيت عطري" },
  ATTAR: { nameEn: "Attar", nameAr: "عطر زيتي" },
  DISCOVERY_SET: { nameEn: "Sample set", nameAr: "مجموعة عينات" },
};

const arabicStyles: Record<string, string> = {
  amber: "عنبر", aquatic: "مائي", aromatic: "عشبي", citrus: "حمضيات",
  floral: "زهري", fresh: "منعش", fruity: "فاكهي", gourmand: "حلو",
  green: "أخضر", leather: "جلدي", musky: "مسكي", oud: "عود",
  powdery: "بودري", smoky: "دخاني", spicy: "توابل", vanilla: "فانيليا",
  warm: "دافئ", woody: "خشبي",
};

export function scentStyleLabel(style: ScentStyle, locale: "en" | "ar") {
  if (locale === "en") return style.nameEn;
  if (style.nameAr && style.nameAr !== style.nameEn) return style.nameAr;
  return arabicStyles[style.slug] || style.nameEn;
}

export function normalizeBrandSearch(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function matchBrandDirectory<T extends { name: string; products: BrandDirectoryProduct[] }>(
  brands: T[],
  { search, letter, profile, concentration }: {
    search: string; letter: string; profile: string; concentration: string;
  },
) {
  const terms = normalizeBrandSearch(search).split(/\s+/).filter(Boolean);
  return brands.flatMap((brand) => {
    const name = normalizeBrandSearch(brand.name);
    if (letter !== "ALL" && !name.startsWith(letter.toLowerCase())) return [];
    const brandMatches = terms.every((term) => name.includes(term));
    const matches = brand.products.filter((product) => {
      if (concentration && product.concentration !== concentration) return false;
      if (profile && !product.profiles.some((style) => style.slug === profile)) return false;
      if (brandMatches) return true;
      const text = normalizeBrandSearch([brand.name, product.nameEn, product.nameAr].join(" "));
      return terms.every((term) => text.includes(term));
    });
    return matches.length || (brandMatches && !profile && !concentration) ? [{ brand, matches }] : [];
  });
}

export function summarizeBrandStyles(products: BrandDirectoryProduct[]) {
  const styles = new Map<string, { style: ScentStyle; count: number }>();
  for (const product of products) {
    for (const style of product.profiles) {
      const existing = styles.get(style.slug);
      if (existing) existing.count += 1;
      else styles.set(style.slug, { style, count: 1 });
    }
  }
  return [...styles.values()]
    .sort((a, b) => b.count - a.count || a.style.nameEn.localeCompare(b.style.nameEn))
    .map(({ style }) => style);
}
