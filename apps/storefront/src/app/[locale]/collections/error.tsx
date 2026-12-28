"use client";

import { useLocale } from "next-intl";
import { Link } from "../../../navigation";

export default function CollectionError({ reset }: { error: Error; reset: () => void }) {
  const ar = useLocale() === "ar";
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <h1 className="font-serif text-3xl text-luxury-text">
        {ar ? "المجموعات غير متاحة مؤقتاً" : "Collections temporarily unavailable"}
      </h1>
      <p className="mt-3 text-base leading-relaxed text-luxury-muted">
        {ar ? "تعذر تحميل المجموعات الآن. يرجى المحاولة مرة أخرى." : "We couldn’t load the collections right now. Please try again."}
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-5">
        <button type="button" onClick={reset} className="editorial-button">
          {ar ? "حاول مرة أخرى" : "Try again"}
        </button>
        <Link href="/shop" className="underline">{ar ? "تسوق العطور" : "Shop fragrances"}</Link>
      </div>
    </div>
  );
}
