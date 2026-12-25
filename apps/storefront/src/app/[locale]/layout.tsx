import React from "react";
import { notFound } from "next/navigation";
import { setRequestLocale, getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { locales, Locale } from "../../i18n";
import { ThemeProvider } from "next-themes";
import { Header } from "../../components/header";
import { Footer } from "../../components/footer";
import { NewsletterSection } from "../../components/NewsletterSection";
import { SupportChatWidget } from "../../components/support-chat-widget";
import { AuthProvider } from "../../context/auth-context";
import { CartProvider } from "../../context/cart-context";
import { WishlistProvider } from "../../context/wishlist-context";
import { CompareProvider } from "../../context/compare-context";
import { SupportProvider } from "../../context/support-context";
import { StorefrontDesignProvider } from "../../context/storefront-design-context";
import { CurrencyProvider } from "../../context/currency-context";
import { CompareBar } from "../../components/compare-bar";
import { FloatingCartBar } from "../../components/floating-cart-bar";
import { AuthModal } from "../../components/auth-modal";
import { generateOrganizationJsonLd, generateWebSiteJsonLd, safeJsonLd } from "../../lib/seo";
import { CatalogService, NotesService, SettingsService } from "@muschio/api";
import { SITE_URL } from "../../lib/site-url";
import { Figtree, Cairo } from "next/font/google";
import "../globals.css";

const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-figtree",
  display: "swap",
});

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  variable: "--font-arabic",
  display: "swap",
});

export const dynamic = "force-dynamic";

export async function generateMetadata(
  props: {
    params: Promise<{ locale: string }>;
  }
) {
  const params = await props.params;

  const {
    locale
  } = params;

  const isAr = locale === "ar";
  return {
    metadataBase: new URL(SITE_URL),
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "any" },
        { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
        { url: "/icon.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: "/favicon.ico",
      apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    },
    title: {
      default: isAr
        ? "موسكيو — عطور النيش النادرة والفاخرة | الإمارات العربية المتحدة"
        : "MUSCHIO — Luxury Niche & Designer Fragrances | United Arab Emirates",
      template: isAr ? "%s | موسكيو" : "%s | MUSCHIO",
    },
    description: isAr
      ? "اكتشف أرقى دور العطور العالمية، خلاصات العطور النقية، مجموعات العينات الفاخرة، ومجلة موسكيو للطقوس العطرية."
      : "Discover rare niche fragrance houses, pure extraits de parfum, artisanal discovery sets, and the Muschio fragrance journal.",
    keywords: isAr
      ? [
          "عطور نيش دبي",
          "عطور أصلية الإمارات",
          "عطور نادرة الإمارات",
          "عطور فاخرة أبوظبي",
          "دهن عود معتق",
          "خلاصات عطور نقية",
          "مجموعات عينات عطور",
          "توصيل عطور دبي",
          "عطور نسائية فاخرة",
          "عطور رجالية فخمة",
        ]
      : [
          "niche perfumes Dubai",
          "luxury perfumes UAE",
          "rare fragrances Dubai",
          "designer perfumes UAE",
          "UAE perfume delivery",
          "fragrance delivery UAE",
          "fragrance discovery sets",
          "oud perfumes Dubai",
          "fragrance notes guide",
          "pure extrait de parfum",
        ],
    alternates: {
      canonical: `${SITE_URL}/${locale}`,
      languages: {
        en: `${SITE_URL}/en`,
        ar: `${SITE_URL}/ar`,
        "en-AE": `${SITE_URL}/en`,
        "ar-AE": `${SITE_URL}/ar`,
        "x-default": `${SITE_URL}/en`,
      },
    },
    openGraph: {
      title: isAr
        ? "موسكيو — عطور النيش النادرة والفاخرة"
        : "MUSCHIO — Luxury Niche & Designer Fragrances",
      description: isAr
        ? "مقتنيات عطرية فاخرة وخلاصات نادرة منتقاة لصفوة عشاق العطور في الإمارات العربية المتحدة."
        : "A considered collection. A personal discovery. Explore fragrance, notes, and the rituals that make a scent your own.",
      url: `${SITE_URL}/${locale}`,
      siteName: isAr ? "موسكيو للعطور الفاخرة" : "Muschio",
      images: [
        {
          url: `${SITE_URL}/icon.png`,
          width: 512,
          height: 512,
          alt: isAr ? "موسكيو للعطور الفاخرة" : "Muschio",
        },
      ],
      locale: isAr ? "ar_AE" : "en_AE",
      alternateLocale: isAr ? ["en_AE"] : ["ar_AE"],
      type: "website",
    },
    twitter: {
      card: "summary",
      title: isAr
        ? "موسكيو — عطور النيش النادرة والفاخرة"
        : "MUSCHIO — Luxury Niche & Designer Fragrances",
      description: isAr
        ? "مقتنيات عطرية فاخرة وخلاصات نادرة منتقاة لصفوة عشاق العطور في الإمارات العربية المتحدة."
        : "A considered collection. A personal discovery. Explore fragrance, notes, and the rituals that make a scent your own.",
      images: [`${SITE_URL}/icon.png`],
    },
  };
}

export default async function RootLayout(
  props: {
    children: React.ReactNode;
    params: Promise<{ locale: string }>;
  }
) {
  const params = await props.params;

  const {
    locale
  } = params;

  const {
    children
  } = props;

  if (!locales.includes(locale as any)) notFound();
  setRequestLocale(locale);

  const messages = await getMessages();
  const isRtl = locale === "ar";
  const orgJsonLd = generateOrganizationJsonLd();
  const websiteJsonLd = generateWebSiteJsonLd(locale);

  let liveBrands: any[] = [];
  let liveNotes: any[] = [];
  let liveScentProfiles: any[] = [];
  let liveSettings: any = null;
  let liveDesignConfig: any = null;
  try {
    const [b, n, sp, s, d] = await Promise.all([
      CatalogService.getBrands().catch(() => null),
      NotesService.getNotes({ limit: 6 }).then((res: any) => res?.items || res || []).catch(() => null),
      CatalogService.getScentProfiles().catch(() => null),
      SettingsService.getSettings().catch(() => null),
      SettingsService.getPublishedDesignConfig().catch(() => null),
    ]);
    liveBrands = Array.isArray(b) ? b : [];
    liveNotes = Array.isArray(n) ? n : [];
    liveScentProfiles = Array.isArray(sp) ? sp : [];
    liveSettings = s;
    liveDesignConfig = d;
  } catch (err) {
    console.warn("Could not load layout navigation items:", err);
  }

  return (
    <html lang={locale} dir={isRtl ? "rtl" : "ltr"} className={`${figtree.variable} ${cairo.variable} font-sans`} suppressHydrationWarning>
      <head>
        {/* Organization & WebSite SearchBox Structured Data for Google GCC Crawlers */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(orgJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(websiteJsonLd) }}
        />
      </head>
      <body className={`${figtree.className} ${figtree.variable} ${cairo.variable} font-sans min-h-screen flex flex-col bg-luxury-canvas text-luxury-text selection:bg-accent selection:text-white transition-colors duration-300 w-full max-w-full overflow-x-hidden`}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
            <StorefrontDesignProvider initialConfig={liveDesignConfig}>
              <AuthProvider>
                <CurrencyProvider>
                  <CartProvider freeShippingThreshold={liveSettings?.freeShippingThreshold || 0}>
                    <WishlistProvider>
                      <CompareProvider>
                        <SupportProvider>
                          <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-50 focus:bg-luxury-surface focus:p-4">{locale === "ar" ? "انتقل إلى المحتوى" : "Skip to content"}</a>
                          <Header locale={locale as Locale} initialBrands={liveBrands} initialNotes={liveNotes} initialScentProfiles={liveScentProfiles} initialSettings={liveSettings} />
                          <main id="main-content" className="flex-1 w-full max-w-full overflow-x-hidden">{children}</main>
                          <NewsletterSection locale={locale as Locale} footerDesign={liveDesignConfig?.footer} />
                          <Footer locale={locale as Locale} brands={liveBrands} settings={liveSettings} footerDesign={liveDesignConfig?.footer} />
                          <SupportChatWidget locale={locale as Locale} settings={liveSettings} />
                          <CompareBar locale={locale as Locale} />
                          <FloatingCartBar locale={locale as Locale} />
                          <AuthModal locale={locale as Locale} />
                        </SupportProvider>
                      </CompareProvider>
                    </WishlistProvider>
                  </CartProvider>
                </CurrencyProvider>
              </AuthProvider>
            </StorefrontDesignProvider>
          </ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

