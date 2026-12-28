import Image from "next/image";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "../navigation";
import { needsUnoptimizedImage } from "../lib/image-source";
import { customerCopy } from "../lib/customer-copy";
import type { getCatalogHero } from "../lib/catalog-hero";

export interface CatalogHeroSectionConfig {
  eyebrowEn?: string;
  eyebrowAr?: string;
  titleEn?: string;
  titleAr?: string;
  subtitleEn?: string;
  subtitleAr?: string;
  ctaTextEn?: string;
  ctaTextAr?: string;
  ctaUrl?: string;
  secondaryCtaTextEn?: string;
  secondaryCtaTextAr?: string;
  secondaryCtaUrl?: string;
  surfaceTone?: "DEFAULT" | "MUTED" | "DARK" | "LIGHT";
  borderRadius?: "NONE" | "SM" | "MD" | "LG" | "XL";
  showBorder?: boolean;
  imagePosition?: "LEFT" | "RIGHT";
}

const SURFACE_CLASSES = {
  DEFAULT: "bg-luxury-surface text-luxury-text",
  MUTED: "bg-luxury-surface2 text-luxury-text",
  DARK: "bg-[#0D0F0D] text-white",
  LIGHT: "bg-white text-[#0A0A0A]",
} as const;

const RADIUS_CLASSES = {
  NONE: "rounded-none",
  SM: "rounded-sm",
  MD: "rounded-lg",
  LG: "rounded-2xl",
  XL: "rounded-3xl",
} as const;

const BUTTON_RADIUS_CLASSES = {
  NONE: "rounded-none",
  SM: "rounded-sm",
  MD: "rounded-md",
  LG: "rounded-lg",
  XL: "rounded-xl",
} as const;

export function CatalogHero({ product, locale, config }: {
  product: NonNullable<Awaited<ReturnType<typeof getCatalogHero>>>;
  locale: "en" | "ar";
  config?: CatalogHeroSectionConfig;
}) {
  const ar = locale === "ar";
  const c = (en: string, arabic: string) => customerCopy(en, arabic, ar);
  const arabicConcentrations: Record<string, string> = {
    EXTRAIT_DE_PARFUM: "خلاصة العطر",
    EAU_DE_PARFUM: "ماء العطر",
    EAU_DE_TOILETTE: "ماء التواليت",
    EAU_DE_COLOGNE: "ماء الكولونيا",
    PARFUM_OIL: "زيت العطر",
    ATTAR: "دهن العود",
    DISCOVERY_SET: "مجموعة عينات",
  };

  const surfaceTone = config?.surfaceTone || "MUTED";
  const borderRadius = config?.borderRadius || "MD";
  const showBorder = config?.showBorder !== false;
  const imageLeft = config?.imagePosition === "LEFT";
  const isDark = surfaceTone === "DARK";

  const eyebrow =
    config?.eyebrowEn || config?.eyebrowAr
      ? c(config.eyebrowEn || "", config.eyebrowAr || "")
      : product.brand.name;
  const title =
    config?.titleEn || config?.titleAr
      ? c(config.titleEn || "", config.titleAr || "")
      : ar
        ? product.nameAr
        : product.nameEn;
  const subtitle =
    config?.subtitleEn || config?.subtitleAr
      ? c(config.subtitleEn || "", config.subtitleAr || "")
      : ar
        ? arabicConcentrations[product.concentration]
        : product.concentration.replaceAll("_", " ");
  const ctaText =
    config?.ctaTextEn || config?.ctaTextAr
      ? c(config.ctaTextEn || "", config.ctaTextAr || "")
      : c("View fragrance", "عرض العطر");
  const ctaUrl = config?.ctaUrl?.trim() || `/product/${product.slug}`;
  const secondaryCtaText =
    config?.secondaryCtaTextEn || config?.secondaryCtaTextAr
      ? c(config.secondaryCtaTextEn || "", config.secondaryCtaTextAr || "")
      : c("Shop all fragrances", "تسوق جميع العطور");
  const secondaryCtaUrl = config?.secondaryCtaUrl?.trim() || "/shop";
  const primaryExternal = /^(https?:)?\/\//i.test(ctaUrl);
  const btnRadius = BUTTON_RADIUS_CLASSES[borderRadius];

  return (
    <section className="mx-auto max-w-[1440px] px-4 pt-4 sm:px-6 md:pt-6 lg:px-10">
      <div
        className={`grid overflow-hidden ${RADIUS_CLASSES[borderRadius]} ${SURFACE_CLASSES[surfaceTone]} ${
          showBorder ? "border border-luxury-border" : ""
        } ${product.image ? "md:grid-cols-2" : ""}`}
      >
        <div
          className={`flex flex-col justify-center gap-4 p-6 sm:p-10 lg:p-14 ${
            imageLeft ? "md:order-2" : "md:order-1"
          }`}
        >
          {eyebrow && (
            <p className={`text-sm font-medium ${isDark ? "text-[#C5A880]" : "text-accent"}`}>{eyebrow}</p>
          )}
          <h2 className="font-serif text-3xl leading-tight sm:text-4xl lg:text-5xl">
            {title}
          </h2>
          {subtitle && (
            <p className={`text-base ${isDark ? "text-neutral-300" : "text-luxury-muted"}`}>
              {subtitle}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-4">
            <Link
              href={ctaUrl}
              className={`inline-flex min-h-12 items-center justify-center gap-2.5 px-7 py-3 text-xs font-medium uppercase tracking-[0.12em] transition-colors ${btnRadius} ${
                isDark
                  ? "bg-white text-[#0A0A0A] hover:bg-neutral-200"
                  : "border border-luxury-text bg-luxury-text text-luxury-canvas hover:border-accent hover:bg-accent hover:text-white"
              }`}
            >
              <span>{ctaText}</span>
              {primaryExternal ? (
                <ArrowUpRight size={16} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
              ) : (
                <ArrowRight size={16} className="shrink-0 rtl:-scale-x-100" aria-hidden="true" />
              )}
            </Link>
            {secondaryCtaText && secondaryCtaUrl && (
              <Link
                href={secondaryCtaUrl}
                className={`editorial-text-link ${isDark ? "text-white border-white hover:text-[#C5A880] hover:border-[#C5A880]" : ""}`}
              >
                {secondaryCtaText}
              </Link>
            )}
          </div>
        </div>
        {product.image && (
          <div
            className={`relative aspect-[4/3] min-h-0 bg-luxury-surface md:aspect-auto md:min-h-[360px] ${
              imageLeft ? "md:order-1" : "md:order-2"
            }`}
          >
            <Image
              src={product.image}
              alt={title}
              fill
              priority
              unoptimized={needsUnoptimizedImage(product.image)}
              sizes="(max-width: 768px) 100vw, 50vw"
              className="object-contain p-4 sm:p-8"
            />
          </div>
        )}
      </div>
    </section>
  );
}
