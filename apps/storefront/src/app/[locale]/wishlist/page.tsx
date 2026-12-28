"use client";

import React, { use } from "react";
import { Link } from "../../../navigation";
import { Button } from "@muschio/ui";
import { useCart } from "../../../context/cart-context";
import { useWishlist, WishlistItem } from "../../../context/wishlist-context";
import { ProductCard } from "../../../components/product-card";
import { Heart, ShoppingBag, Trash2, ArrowLeft, Sparkles } from "lucide-react";

export default function WishlistPage(
  props: {
    params: Promise<{ locale: "en" | "ar" }>;
  }
) {
  const params = use(props.params);

  const {
    locale
  } = params;

  const isAr = locale === "ar";
  const { addItem } = useCart();
  const { items, removeItem, clearWishlist } = useWishlist();

  const handleAddToCart = async (item: WishlistItem) => {
    if (!item.variantId) return;
    await addItem({
      variantId: item.variantId,
      slug: item.slug,
      title: item.nameEn,
      titleAr: item.nameAr || item.nameEn,
      brand: item.brand,
      price: item.price,
      compareAtPrice: item.compareAtPrice,
      quantity: 1,
      image: item.image,
      sizeLabel: "100ml Standard",
    });
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-12 space-y-8 sm:space-y-12">
      {/* Back Link */}
      <div>
        <Link
          href="/shop"
          className="inline-flex items-center gap-2 text-xs font-sans uppercase tracking-widest text-luxury-muted hover:text-luxury-text transition-colors"
        >
          <ArrowLeft size={14} className="rtl:rotate-180" />
          <span>{isAr ? "العودة للمتجر" : "Back to Catalog"}</span>
        </Link>
      </div>

      {/* Header */}
      <div className="border-b border-luxury-border pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-accent text-xs font-sans font-medium uppercase tracking-widest">
            <Heart size={14} className="fill-accent text-accent" />
            <span>{isAr ? "خزانتك المفضلة" : "Private Wishlist"}</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-5xl text-luxury-text font-normal">
            {isAr ? "خزانتك العطرية المختارة" : "Your Curated Fragrance Vault"}
          </h1>
          <p className="text-xs sm:text-sm text-luxury-muted font-sans max-w-xl">
            {isAr
              ? "تحف عطرية نيش قمت بحفظها لاقتنائها أو تجربتها عبر عينات الاستكشاف الرسمية."
              : "Masterpieces curated for acquisition or sampling via official discovery vials."}
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-sans text-luxury-muted">
          <span>
            {items.length} {isAr ? "عطور محفوظة" : "saved fragrances"}
          </span>
          {items.length > 0 && (
            <button
              onClick={clearWishlist}
              className="text-luxury-muted hover:text-rose-500 transition-colors underline underline-offset-4"
            >
              {isAr ? "تفريغ القائمة" : "Clear Vault"}
            </button>
          )}
        </div>
      </div>

      {/* Content */}
      {items.length === 0 ? (
        <div className="py-16 sm:py-24 text-center border border-luxury-border bg-luxury-surface space-y-6 max-w-lg mx-auto p-6 sm:p-10">
          <div className="w-14 h-14 mx-auto rounded-full bg-accent/10 flex items-center justify-center text-accent">
            <Heart size={24} />
          </div>
          <div className="space-y-2">
            <h2 className="font-serif text-2xl text-luxury-text font-normal">
              {isAr ? "قائمة رغباتك فارغة حالياً" : "Your Wishlist is Empty"}
            </h2>
            <p className="text-xs text-luxury-muted font-sans">
              {isAr
                ? "استكشف أندر العطور النيش والخلاصات العطرية الملكية وأضفها إلى خزانتك الخاصة."
                : "Explore rare niche extraits and royal essences to build your bespoke wishlist."}
            </p>
          </div>
          <Button asChild variant="primary" size="md">
            <Link href="/shop">
              {isAr ? "استكشف المجموعة" : "Explore The Vault"}
            </Link>
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-5">
          {items.map((item) => (
            <div key={item.slug} className="flex flex-col justify-between gap-2">
              <ProductCard
                slug={item.slug}
                nameEn={item.nameEn}
                nameAr={item.nameAr}
                brand={item.brand}
                brandType={item.brandType}
                concentration={item.concentration}
                price={item.price}
                compareAtPrice={item.compareAtPrice}
                image={item.image || "/product-placeholder.svg"}
                locale={locale}
              />
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <Button
                  onClick={() => handleAddToCart(item)}
                  variant="primary"
                  size="sm"
                  className="w-full h-9 px-2 text-[11px] tracking-[0.08em] flex items-center justify-center gap-1"
                >
                  <ShoppingBag size={12} className="shrink-0" />
                  <span>{isAr ? "أضف" : "Bag"}</span>
                </Button>
                <Button
                  onClick={() => removeItem(item.slug)}
                  variant="outline"
                  size="sm"
                  className="w-full h-9 px-2 text-[11px] tracking-[0.08em] flex items-center justify-center gap-1 hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-400"
                  aria-label={isAr ? "إزالة من المفضلة" : "Remove item"}
                >
                  <Trash2 size={12} className="shrink-0" />
                  <span>{isAr ? "إزالة" : "Remove"}</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Discovery Sets Banner */}
      <div className="border border-luxury-border bg-luxury-surface p-6 sm:p-10 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-2 text-center md:text-start">
          <div className="inline-flex items-center gap-1.5 text-accent text-xs font-sans font-medium uppercase tracking-widest">
            <Sparkles size={14} />
            <span>
              {isAr ? "مجموعة العينات الملكية" : "5x2ml Bespoke Discovery Set"}
            </span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal">
            {isAr
              ? "جرب العطور على بشرتك قبل اقتناء الزجاجة الكاملة"
              : "Sample on Skin Before Acquiring Full Bottles"}
          </h2>
          <p className="text-xs sm:text-sm text-luxury-muted font-sans max-w-xl">
            {isAr
              ? "اطلع على مجموعات العينات المتاحة حالياً لتجربة العطور قبل اختيار الزجاجة الكاملة."
              : "Check currently available discovery sets to sample fragrances before choosing a full bottle."}
          </p>
        </div>

        <Button asChild variant="primary" size="lg" className="whitespace-nowrap px-8">
          <Link href="/discover/sets">
            {isAr ? "صمم مجموعتك الآن" : "Build Discovery Set"}
          </Link>
        </Button>
      </div>
    </div>
  );
}
