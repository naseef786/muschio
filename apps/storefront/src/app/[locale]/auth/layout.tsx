import type { ReactNode } from "react";
import { buildLocalizedMetadata, type StorefrontLocale } from "../../../lib/page-metadata";

export async function generateMetadata({ params }: { params: Promise<{ locale: StorefrontLocale }> }) {
  const { locale } = await params;
  return buildLocalizedMetadata({
    locale, path: "/auth", index: false,
    title: locale === "ar" ? "تسجيل الدخول | موسكيو" : "Sign In | Muschio",
    description: locale === "ar" ? "سجل الدخول إلى حساب موسكيو." : "Sign in to your Muschio account.",
  });
}
export default function AuthLayout({ children }: { children: ReactNode }) { return children; }
