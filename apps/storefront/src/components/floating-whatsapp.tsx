"use client";

import React from "react";
import { usePathname } from "../navigation";
import { useCart } from "../context/cart-context";

export function FloatingWhatsApp({
  locale = "en",
  settings,
}: {
  locale?: "en" | "ar";
  settings?: {
    whatsappNumber?: string | null;
    whatsappDefaultMsg?: string | null;
  } | null;
}) {
  const isAr = locale === "ar";
  const pathname = usePathname();
  const { itemCount } = useCart();

  const isPdp = typeof pathname === "string" && pathname.includes("/product/");
  const isExcludedPage =
    typeof pathname === "string" &&
    (pathname.startsWith("/checkout") ||
      pathname.startsWith("/cart") ||
      pathname.startsWith("/order-confirmation"));

  // Check if floating cart bar is actively shown
  const hasFloatingCartBar = itemCount > 0 && !isPdp && !isExcludedPage;

  const waNumber = settings?.whatsappNumber || "971543731674";
  const waMsg = settings?.whatsappDefaultMsg || (isAr
    ? "مرحباً بكم في مسكيو للعطور الفاخرة، أود الاستفسار عن مجموعة العطور."
    : "Hello Muschio Haute Parfumerie, I would like to inquire about your fragrance collection."
  );

  const whatsappUrl = `https://wa.me/${waNumber.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(waMsg)}`;
  const titleText = isAr ? "تواصل عبر واتساب" : "Chat on WhatsApp";

  // Prevent overlapping bottom bars:
  // 1. When FloatingCartBar is active: elevate above the cart bar so Checkout button is not blocked
  // 2. On PDP: elevate above the sticky PDP Add to Cart bar
  // 3. Otherwise: position naturally near bottom edge
  const bottomClass = hasFloatingCartBar
    ? "bottom-[calc(6.25rem+env(safe-area-inset-bottom))] md:bottom-6"
    : isPdp
      ? "bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6"
      : "bottom-[calc(1.25rem+env(safe-area-inset-bottom))] md:bottom-6";

  return (
    <aside
      aria-label={titleText}
      className={`fixed ${bottomClass} end-4 md:end-6 z-30 pointer-events-auto select-none transition-all duration-300 ease-out`}
    >
      <a
        href={whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={titleText}
        title={titleText}
        className="group relative flex items-center justify-center w-14 h-14 sm:w-15 sm:h-15 rounded-full bg-[#25D366] hover:bg-[#20ba59] text-white shadow-[0_4px_16px_rgba(37,211,102,0.35)] hover:shadow-[0_6px_24px_rgba(37,211,102,0.5)] transition-all duration-200 hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-[#25D366]/50 focus:ring-offset-2 focus:ring-offset-background"
      >
        {/* Authentic WhatsApp Glyph */}
        <svg
          width={30}
          height={30}
          className="w-7 h-7 sm:w-8 sm:h-8 fill-current drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
        </svg>
      </a>
    </aside>
  );
}
