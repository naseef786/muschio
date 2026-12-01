"use client";

import React, { useEffect, useState } from "react";
import { Crown, Check, X, Loader2, ArrowRight, Sparkles } from "lucide-react";
import { Link, useRouter } from "../navigation";
import { useAuth } from "../context/auth-context";
import { useCart } from "../context/cart-context";
import { useWishlist } from "../context/wishlist-context";
import { customerCopy } from "../lib/customer-copy";

export function AuthModal({ locale = "en" }: { locale?: "en" | "ar" }) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const router = useRouter();

  const {
    authModalOpen,
    authModalOptions,
    closeAuthModal,
    login,
    signup,
  } = useAuth();
  const { itemCount: cartCount } = useCart();
  const { itemCount: wishlistCount } = useWishlist();

  const [tab, setTab] = useState<"LOGIN" | "SIGNUP">("LOGIN");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!authModalOpen) return;
    setTab(authModalOptions.mode || "LOGIN");
    setEmail(authModalOptions.email || "");
    setName(authModalOptions.name || "");
    setPhone(authModalOptions.phone || "");
    setPassword("");
    setError("");
  }, [authModalOpen, authModalOptions]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    if (tab === "SIGNUP" && !name.trim()) return;

    setLoading(true);
    setError("");
    try {
      const ok =
        tab === "LOGIN"
          ? await login(email.trim(), password)
          : await signup({
              name: name.trim(),
              email: email.trim(),
              phone: phone.trim() || undefined,
              password,
            });

      if (!ok) {
        setError(
          tab === "LOGIN"
            ? c("Invalid email or password. Please check your details or create an account.", "بيانات الدخول غير صحيحة. يرجى التحقق أو إنشاء حساب جديد.")
            : c("Could not create account. If this email is already registered, please sign in.", "تعذر إنشاء الحساب. إذا كان البريد مسجلاً مسبقاً، يرجى تسجيل الدخول."),
        );
        return;
      }

      closeAuthModal();
      if (authModalOptions.redirectTo) {
        router.push(authModalOptions.redirectTo);
      }
    } finally {
      setLoading(false);
    }
  };

  const fullPageParams = new URLSearchParams();
  fullPageParams.set("mode", tab.toLowerCase());
  if (email.trim()) fullPageParams.set("email", email.trim());
  if (name.trim()) fullPageParams.set("name", name.trim());
  if (phone.trim()) fullPageParams.set("phone", phone.trim());
  if (authModalOptions.redirectTo) fullPageParams.set("redirect", authModalOptions.redirectTo);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={closeAuthModal}
      role="dialog"
      aria-modal="true"
      aria-label={c("Sign In or Create Account", "تسجيل الدخول أو إنشاء حساب")}
    >
      <div
        className="w-full max-w-md border border-luxury-border bg-luxury-surface text-luxury-text rounded-sm shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6 border-b border-luxury-border bg-luxury-surface2 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Crown size={16} className="text-accent" />
              <span className="eyebrow text-accent">
                {c("MUSCHIO PRIVILEGE", "مسكيو بريفيلج")}
              </span>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-normal text-luxury-text">
              {authModalOptions.title ||
                (tab === "LOGIN"
                  ? c("Sign in to your account", "تسجيل الدخول إلى حسابك")
                  : c("Create your account", "أنشئ حسابك الشخصي"))}
            </h2>
            {authModalOptions.subtitle && (
              <p className="text-xs text-luxury-muted leading-relaxed">
                {authModalOptions.subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label={c("Close", "إغلاق")}
            className="w-8 h-8 flex items-center justify-center rounded-sm text-luxury-muted hover:text-luxury-text hover:bg-luxury-surface transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Tabs */}
          <div className="flex border border-luxury-border rounded-sm overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setTab("LOGIN");
                setError("");
              }}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                tab === "LOGIN"
                  ? "bg-luxury-text text-luxury-canvas"
                  : "bg-luxury-surface text-luxury-muted hover:text-luxury-text"
              }`}
            >
              {c("Sign In", "تسجيل الدخول")}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("SIGNUP");
                setError("");
              }}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                tab === "SIGNUP"
                  ? "bg-luxury-text text-luxury-canvas"
                  : "bg-luxury-surface text-luxury-muted hover:text-luxury-text"
              }`}
            >
              {c("Create Account", "إنشاء حساب")}
            </button>
          </div>

          {(cartCount > 0 || wishlistCount > 0) && (
            <div className="p-3 rounded-sm border border-luxury-border bg-luxury-surface2 flex items-start gap-2.5 text-[11px] text-luxury-muted">
              <Sparkles size={14} className="text-accent flex-shrink-0 mt-0.5" />
              <span>
                {c(
                  `Your current ${cartCount > 0 ? `${cartCount} bag item(s)` : ""}${cartCount > 0 && wishlistCount > 0 ? " and " : ""}${wishlistCount > 0 ? `${wishlistCount} wishlist item(s)` : ""} will automatically sync with your profile.`,
                  "ستتم مزامنة حقيبة التسوق والمفضلة الحالية تلقائياً مع حسابك.",
                )}
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === "SIGNUP" && (
              <>
                <div>
                  <label className="block text-xs font-medium text-luxury-text mb-1">
                    {c("Full Name", "الاسم الكامل")}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={c("e.g. Abdullah Al-Falasi", "مثال: عبد الله الفلاسي")}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="glass-input w-full p-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-luxury-text mb-1">
                    {c("Phone (UAE)", "رقم الهاتف")}
                  </label>
                  <input
                    type="tel"
                    placeholder="+971 50 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="glass-input w-full p-2.5 text-xs"
                  />
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-luxury-text mb-1">
                {c("Email Address", "البريد الإلكتروني")}
              </label>
              <input
                type="email"
                required
                placeholder="client@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="glass-input w-full p-2.5 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-luxury-text mb-1">
                {c("Password", "كلمة المرور")}
              </label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="glass-input w-full p-2.5 text-xs"
              />
            </div>

            {error && <p className="text-xs text-red-600">{error}</p>}

            <button
              type="submit"
              disabled={loading}
              className="editorial-button w-full text-xs py-3 inline-flex items-center justify-center gap-2"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              <span>
                {loading
                  ? c("Syncing profile…", "جارٍ المزامنة…")
                  : tab === "LOGIN"
                    ? c("Sign In & Sync Profile", "تسجيل الدخول والمزامنة")
                    : c("Create Account (+100 Welcome Points)", "إنشاء الحساب (+١٠٠ نقطة ترحيبية)")}
              </span>
            </button>
          </form>

          <div className="pt-3 border-t border-luxury-border flex items-center justify-between text-[11px] text-luxury-muted">
            <span className="inline-flex items-center gap-1">
              <Check size={12} className="text-emerald-600" />
              {c("5% loyalty rewards on every order", "٥٪ رصيد ولاء على كل طلب")}
            </span>
            <Link
              href={`/auth?${fullPageParams.toString()}`}
              onClick={closeAuthModal}
              className="text-accent hover:underline inline-flex items-center gap-1 font-medium"
            >
              <span>{c("Full Page", "صفحة كاملة")}</span>
              <ArrowRight size={11} className="rtl:rotate-180" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
