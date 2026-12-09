"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, CheckCircle2, Loader2, Mail, ShieldCheck, Sparkles } from "lucide-react";
import type { FooterDesignConfig, NewsletterPreference } from "@muschio/types";
import { Link, usePathname } from "../navigation";
import { muschioApi } from "../lib/api";
import { customerCopy } from "../lib/customer-copy";

interface NewsletterSectionProps {
  locale: "en" | "ar";
  footerDesign?: Partial<FooterDesignConfig> | null;
}

const PREFERENCE_OPTIONS: Array<{
  id: NewsletterPreference;
  labelEn: string;
  labelAr: string;
}> = [
  { id: "new_arrivals", labelEn: "New Arrivals", labelAr: "أحدث الإصدارات" },
  { id: "oud_rare", labelEn: "Oud & Rare", labelAr: "العود والنوادر" },
  { id: "sample_sets", labelEn: "Sample Sets", labelAr: "مجموعات العينات" },
  { id: "private_offers", labelEn: "Private Offers", labelAr: "عروض خاصة" },
];

export function NewsletterSection({ locale, footerDesign }: NewsletterSectionProps) {
  const pathname = usePathname();
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);

  const [email, setEmail] = useState("");
  const [selectedPrefs, setSelectedPrefs] = useState<NewsletterPreference[]>([
    "new_arrivals",
    "private_offers",
  ]);
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedState, setSubmittedState] = useState<{
    email: string;
    alreadySubscribed: boolean;
    preferences: NewsletterPreference[];
  } | null>(null);

  const mountedAtRef = useRef<number>(Date.now());
  useEffect(() => {
    mountedAtRef.current = Date.now();
  }, []);

  if (footerDesign?.showNewsletter === false) return null;

  const isExcludedRoute =
    typeof pathname === "string" &&
    (pathname.startsWith("/checkout") ||
      pathname.startsWith("/order-confirmation") ||
      pathname.startsWith("/admin"));

  if (isExcludedRoute) return null;

  const eyebrow = isAr
    ? footerDesign?.newsletterEyebrowAr || "القائمة الخاصة"
    : footerDesign?.newsletterEyebrowEn || "PRIVATE LIST";

  const title = isAr
    ? footerDesign?.newsletterTitleAr || "كن أول من يعرف عن الإصدارات الجديدة"
    : footerDesign?.newsletterTitleEn || "Stay Ahead of New Releases";

  const subtitle = isAr
    ? footerDesign?.newsletterSubtitleAr ||
      "وصول مبكر لأندر العطور، التوفرات الموسمية، والعروض الخاصة داخل الإمارات."
    : footerDesign?.newsletterSubtitleEn ||
      "Early access to rare bottles, seasonal restocks, and private UAE offers.";

  const placeholder = isAr
    ? footerDesign?.newsletterPlaceholderAr || "أدخل بريدك الإلكتروني"
    : footerDesign?.newsletterPlaceholderEn || "Enter your email address";

  const buttonLabel = isAr
    ? footerDesign?.newsletterButtonAr || "اشترك الآن"
    : footerDesign?.newsletterButtonEn || "Subscribe";

  const showPrefs = footerDesign?.showNewsletterPreferences !== false;

  const togglePref = (id: NewsletterPreference) => {
    setSelectedPrefs((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        c(
          "Please enter a valid email address.",
          "يرجى إدخال بريد إلكتروني صحيح.",
        ),
      );
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);

    try {
      const result = await muschioApi.subscribeNewsletter({
        email: cleanEmail,
        locale,
        preferences: showPrefs ? selectedPrefs : [],
        source: "storefront_footer",
        website: honeypot || undefined,
        _timeElapsed: Math.max(2000, Date.now() - mountedAtRef.current),
      });

      if (!result.ok) {
        setErrorMsg(
          result.message ||
            c(
              "Could not complete your subscription right now.",
              "تعذر إتمام الاشتراك حالياً. يرجى المحاولة مرة أخرى.",
            ),
        );
        return;
      }

      setSubmittedState({
        email: cleanEmail.toLowerCase(),
        alreadySubscribed: Boolean(result.alreadySubscribed),
        preferences: showPrefs ? [...selectedPrefs] : [],
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-labelledby="muschio-newsletter-heading"
      className="relative overflow-hidden border-t border-luxury-border/70 bg-luxury-surface2/80 dark:bg-[#101310]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 start-1/4 h-56 w-56 rounded-full bg-accent/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 end-1/4 h-56 w-56 rounded-full bg-[#C5A880]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1440px] px-4 py-10 sm:px-6 sm:py-14 lg:px-10 lg:py-16">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
          {/* Editorial Left Column */}
          <div className="space-y-3.5 text-center lg:col-span-6 lg:text-start">
            <div className="inline-flex items-center gap-2 rounded-full border border-luxury-borderBold/80 bg-luxury-surface/90 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-accent shadow-sm">
              <Sparkles size={12} aria-hidden="true" />
              <span>{eyebrow}</span>
            </div>

            <h2
              id="muschio-newsletter-heading"
              className="font-serif text-2xl font-normal leading-[1.18] tracking-[-0.015em] text-luxury-text sm:text-3xl lg:text-[2.1rem]"
            >
              {title}
            </h2>

            <p className="mx-auto max-w-xl text-sm leading-relaxed text-luxury-muted lg:mx-0 sm:text-[15px]">
              {subtitle}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-1 text-xs text-luxury-muted lg:justify-start">
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-accent" aria-hidden="true" />
                <span>{c("First to know on drops", "أولوية في الإصدارات الجديدة")}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-accent" aria-hidden="true" />
                <span>{c("Restock alerts", "تنبيهات توفر العطور")}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check size={14} className="text-accent" aria-hidden="true" />
                <span>{c("Private UAE offers", "عروض حصرية في الإمارات")}</span>
              </span>
            </div>
          </div>

          {/* Interactive Subscription Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-luxury-borderBold/80 bg-luxury-surface/95 p-5 shadow-[0_16px_44px_-24px_rgba(0,0,0,0.12)] backdrop-blur-sm dark:bg-[#151915]/95 dark:shadow-[0_16px_44px_-20px_rgba(0,0,0,0.55)] sm:p-6">
              {submittedState ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="space-y-4 py-1 text-center sm:text-start"
                >
                  <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
                      <CheckCircle2 size={20} aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-base font-semibold text-luxury-text">
                        {submittedState.alreadySubscribed
                          ? c("Preferences updated", "تم تحديث اشتراكك")
                          : c("You are on the list", "تم تأكيد اشتراكك بنجاح")}
                      </h3>
                      <p className="text-xs leading-relaxed text-luxury-muted sm:text-sm">
                        {submittedState.alreadySubscribed
                          ? c(
                              `We saved your fragrance updates for ${submittedState.email}.`,
                              `تم تحديث اهتماماتك العطرية للبريد ${submittedState.email}.`,
                            )
                          : c(
                              `Welcome. We will send curated updates to ${submittedState.email}.`,
                              `أهلاً بك. سنرسل لك التحديثات المختارة على ${submittedState.email}.`,
                            )}
                      </p>
                    </div>
                  </div>

                  {submittedState.preferences.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5 sm:justify-start">
                      {submittedState.preferences.map((prefId) => {
                        const meta = PREFERENCE_OPTIONS.find((item) => item.id === prefId);
                        if (!meta) return null;
                        return (
                          <span
                            key={prefId}
                            className="inline-flex items-center gap-1 rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent"
                          >
                            <Check size={11} aria-hidden="true" />
                            <span>{c(meta.labelEn, meta.labelAr)}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-3 border-t border-luxury-border/70 pt-3 text-xs sm:justify-between">
                    <button
                      type="button"
                      onClick={() => setSubmittedState(null)}
                      className="font-medium text-accent hover:underline"
                    >
                      {c("Update interests or email", "تعديل البريد أو الاهتمامات")}
                    </button>
                    <Link href="/shop" className="font-medium text-luxury-text hover:text-accent">
                      {c("Browse Fragrances →", "تصفح العطور ←")}
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-4">
                  {/* Optional Interest Chips */}
                  {showPrefs && (
                    <div className="space-y-2">
                      <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-luxury-muted">
                        {c("What would you like to receive?", "ما الذي يهمك متابعته؟")}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {PREFERENCE_OPTIONS.map((option) => {
                          const active = selectedPrefs.includes(option.id);
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => togglePref(option.id)}
                              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                  ? "border-accent bg-accent/15 text-luxury-text dark:bg-accent/20"
                                  : "border-luxury-borderBold bg-luxury-canvas/70 text-luxury-muted hover:border-luxury-text/40 hover:text-luxury-text"
                              }`}
                            >
                              {active && (
                                <Check size={12} className="shrink-0 text-accent" aria-hidden="true" />
                              )}
                              <span>{c(option.labelEn, option.labelAr)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Honeypot field for bot defense */}
                  <div className="sr-only" aria-hidden="true">
                    <label htmlFor="newsletter-website-hp">Website</label>
                    <input
                      id="newsletter-website-hp"
                      type="text"
                      name="website"
                      tabIndex={-1}
                      autoComplete="off"
                      value={honeypot}
                      onChange={(e) => setHoneypot(e.target.value)}
                    />
                  </div>

                  {/* Email + Submit Control */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch">
                    <label htmlFor="muschio-newsletter-email" className="sr-only">
                      {placeholder}
                    </label>
                    <div className="relative flex flex-1 items-center rounded-xl border border-luxury-borderBold bg-luxury-canvas transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15">
                      <Mail
                        size={17}
                        aria-hidden="true"
                        className="pointer-events-none ms-3.5 shrink-0 text-luxury-muted"
                      />
                      <input
                        id="muschio-newsletter-email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (errorMsg) setErrorMsg(null);
                        }}
                        placeholder={placeholder}
                        aria-invalid={Boolean(errorMsg)}
                        aria-describedby={errorMsg ? "muschio-newsletter-error" : undefined}
                        className="min-h-12 w-full bg-transparent px-3 py-2.5 text-sm text-luxury-text placeholder:text-luxury-muted focus:outline-none"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-luxury-text px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-luxury-canvas transition-colors hover:bg-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-65 sm:px-7"
                    >
                      {submitting ? (
                        <>
                          <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                          <span>{c("Saving...", "جاري الاشتراك...")}</span>
                        </>
                      ) : (
                        <>
                          <span>{buttonLabel}</span>
                          <ArrowRight size={15} aria-hidden="true" className="rtl:-scale-x-100" />
                        </>
                      )}
                    </button>
                  </div>

                  {errorMsg && (
                    <p
                      id="muschio-newsletter-error"
                      role="alert"
                      className="text-xs font-medium text-rose-600 dark:text-rose-400"
                    >
                      {errorMsg}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-luxury-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck size={13} className="shrink-0 text-accent" aria-hidden="true" />
                      <span>
                        {c(
                          "No spam. Unsubscribe with one click anytime.",
                          "بدون رسائل مزعجة. يمكنك إلغاء الاشتراك في أي وقت.",
                        )}
                      </span>
                    </span>
                    <Link href="/privacy" className="underline decoration-luxury-borderBold underline-offset-4 hover:text-luxury-text">
                      {c("Privacy Policy", "سياسة الخصوصية")}
                    </Link>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
