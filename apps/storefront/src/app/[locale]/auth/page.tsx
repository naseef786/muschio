"use client";

import React, { Suspense, useEffect, useState, use } from "react";
import { useSearchParams } from "next/navigation";
import { Crown, Check, Sparkles, Loader2, ArrowLeft } from "lucide-react";
import { Link, useRouter } from "../../../navigation";
import { useAuth } from "../../../context/auth-context";
import { useCart } from "../../../context/cart-context";
import { useWishlist } from "../../../context/wishlist-context";
import { customerCopy } from "../../../lib/customer-copy";

function AuthPageInner({ locale }: { locale: "en" | "ar" }) {
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const router = useRouter();
  const searchParams = useSearchParams();

  const { isLoggedIn, login, signup } = useAuth();
  const { itemCount: cartCount } = useCart();
  const { itemCount: wishlistCount } = useWishlist();

  const initialMode = searchParams.get("mode")?.toUpperCase() === "SIGNUP" ? "SIGNUP" : "LOGIN";
  const redirectTarget = searchParams.get("redirect") || "/account";

  const [authTab, setAuthTab] = useState<"LOGIN" | "SIGNUP">(initialMode);
  const [authEmail, setAuthEmail] = useState(searchParams.get("email") || "");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState(searchParams.get("name") || "");
  const [authPhone, setAuthPhone] = useState(searchParams.get("phone") || "");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  useEffect(() => {
    if (isLoggedIn) {
      router.replace(redirectTarget);
    }
  }, [isLoggedIn, router, redirectTarget]);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword.trim()) return;
    setAuthLoading(true);
    setAuthError("");
    try {
      const ok = await login(authEmail.trim(), authPassword);
      if (!ok) {
        setAuthError(
          c(
            "Invalid email or password. Please verify your details or create an account.",
            "البريد الإلكتروني أو كلمة المرور غير صحيحة. يرجى التحقق أو إنشاء حساب.",
          ),
        );
        return;
      }
      router.push(redirectTarget);
    } catch {
      setAuthError(c("Failed to authenticate.", "تعذر تسجيل الدخول."));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authName.trim() || !authEmail.trim() || !authPassword.trim()) return;
    setAuthLoading(true);
    setAuthError("");
    try {
      const ok = await signup({
        name: authName.trim(),
        email: authEmail.trim(),
        phone: authPhone.trim() || undefined,
        password: authPassword,
      });
      if (!ok) {
        setAuthError(
          c(
            "Could not create account. If you already registered with this email, please sign in.",
            "تعذر إنشاء الحساب. إذا كان هذا البريد مسجلاً بالفعل، يرجى تسجيل الدخول.",
          ),
        );
        return;
      }
      router.push(redirectTarget);
    } catch {
      setAuthError(c("Failed to register profile.", "تعذر إنشاء الحساب."));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-14 space-y-8">
      <div className="flex items-center justify-between border-b border-luxury-border pb-5">
        <div>
          <span className="eyebrow text-accent mb-1">
            {c("PRIVATE CLIENT ACCESS", "بوابة العملاء")}
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl text-luxury-text font-normal">
            {authTab === "LOGIN"
              ? c("Sign In to Muschio", "تسجيل الدخول إلى موسكيو")
              : c("Create Your Muschio Account", "إنشاء حساب موسكيو")}
          </h1>
        </div>
        <Link
          href="/shop"
          className="text-xs font-sans text-luxury-muted hover:text-luxury-text inline-flex items-center gap-1.5 transition-colors"
        >
          <ArrowLeft size={14} className="rtl:rotate-180" />
          <span>{c("Continue Shopping", "متابعة التسوق")}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 border border-luxury-border bg-luxury-surface rounded-sm overflow-hidden">
        <div className="lg:col-span-5 p-6 sm:p-10 bg-luxury-surface2 border-b lg:border-b-0 lg:border-e border-luxury-border flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Crown size={20} className="text-accent" />
              <span className="eyebrow text-accent">
                {c("MUSCHIO PRIVILEGE CLUB", "نادي مسكيو للعضوية الحصرية")}
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl text-luxury-text font-normal leading-tight">
              {c("Acquire with Privilege.", "اقتنِ عطورك بمزايا حصرية.")}
            </h2>
            <p className="text-xs text-luxury-muted leading-relaxed">
              {c(
                "Join our community of fragrance lovers across the UAE. Save multiple delivery addresses for fast checkout, earn 5% reward points on every order, and sync your bag, wishlist, and past orders automatically.",
                "انضم لمجتمع عشاق العطور في الإمارات. احفظ عناوين التوصيل لتسهيل الشراء بسرعة، واكسب ٥٪ نقاط مكافآت مع كل طلب، وزامن حقيبتك ومفضلتك وطلباتك السابقة تلقائياً.",
              )}
            </p>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-luxury-border text-xs text-luxury-text">
            <div className="flex items-center gap-2">
              <Check size={14} className="text-emerald-600 flex-shrink-0" />
              <span>{c("Saved UAE Address Book", "دفتر عناوين التوصيل في الإمارات")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check size={14} className="text-emerald-600 flex-shrink-0" />
              <span>{c("Earn 5% Olfactory Loyalty credits on every purchase", "كسب ٥٪ رصيد ولاء عطري على كل طلب")}</span>
            </div>
            <div className="flex items-center gap-2">
              <Check size={14} className="text-emerald-600 flex-shrink-0" />
              <span>{c("Automatic Cart, Wishlist & Guest Order Sync", "مزامنة تلقائية للحقيبة والمفضلة والطلبات")}</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-10 space-y-6">
          <div className="flex border border-luxury-border rounded-sm overflow-hidden">
            <button
              type="button"
              onClick={() => {
                setAuthTab("LOGIN");
                setAuthError("");
              }}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                authTab === "LOGIN"
                  ? "bg-luxury-text text-luxury-canvas"
                  : "bg-luxury-surface text-luxury-muted hover:text-luxury-text"
              }`}
            >
              {c("Sign In", "تسجيل الدخول")}
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab("SIGNUP");
                setAuthError("");
              }}
              className={`flex-1 py-2.5 text-xs font-medium transition-colors ${
                authTab === "SIGNUP"
                  ? "bg-luxury-text text-luxury-canvas"
                  : "bg-luxury-surface text-luxury-muted hover:text-luxury-text"
              }`}
            >
              {c("Create Account", "إنشاء حساب")}
            </button>
          </div>

          {(cartCount > 0 || wishlistCount > 0) && (
            <div className="p-3 rounded-sm border border-luxury-border bg-luxury-surface2 flex items-start gap-2.5 text-xs text-luxury-muted">
              <Sparkles size={15} className="text-accent flex-shrink-0 mt-0.5" />
              <span>
                {c(
                  `Your current ${cartCount > 0 ? `${cartCount} bag item(s)` : ""}${cartCount > 0 && wishlistCount > 0 ? " and " : ""}${wishlistCount > 0 ? `${wishlistCount} wishlist item(s)` : ""} will automatically sync with your profile once signed in.`,
                  "ستتم مزامنة حقيبة التسوق والمفضلة الحالية تلقائياً مع ملفك الشخصي فور تسجيل الدخول.",
                )}
              </span>
            </div>
          )}

          {authTab === "LOGIN" ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-luxury-text mb-1.5">
                  {c("Email Address", "البريد الإلكتروني")}
                </label>
                <input
                  type="email"
                  required
                  placeholder="client@example.com"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="glass-input w-full p-3 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-luxury-text mb-1.5">
                  {c("Password", "كلمة المرور")}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="glass-input w-full p-3 text-xs"
                />
              </div>

              {authError && <p className="text-xs text-red-600">{authError}</p>}

              <button
                type="submit"
                disabled={authLoading}
                className="editorial-button w-full text-xs py-3.5 inline-flex items-center justify-center gap-2"
              >
                {authLoading && <Loader2 size={14} className="animate-spin" />}
                <span>
                  {authLoading
                    ? c("Signing In…", "جارٍ الدخول…")
                    : c("Sign In & Sync Profile", "دخول ومزامنة الحساب")}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignupSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-luxury-text mb-1.5">
                  {c("Full Name", "الاسم الكامل")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={c("e.g. Abdullah Al-Falasi", "مثال: عبد الله الفلاسي")}
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="glass-input w-full p-3 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-luxury-text mb-1.5">
                    {c("Email Address", "البريد الإلكتروني")}
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="client@example.com"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="glass-input w-full p-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-luxury-text mb-1.5">
                    {c("Phone (UAE)", "رقم الهاتف")}
                  </label>
                  <input
                    type="tel"
                    placeholder="+971 50 123 4567"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    className="glass-input w-full p-3 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-luxury-text mb-1.5">
                  {c("Create Password", "إنشاء كلمة المرور")}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  placeholder="••••••••"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="glass-input w-full p-3 text-xs"
                />
              </div>

              {authError && <p className="text-xs text-red-600">{authError}</p>}

              <button
                type="submit"
                disabled={authLoading}
                className="editorial-button w-full text-xs py-3.5 inline-flex items-center justify-center gap-2"
              >
                {authLoading && <Loader2 size={14} className="animate-spin" />}
                <span>
                  {authLoading
                    ? c("Creating Account…", "جارٍ إنشاء الحساب…")
                    : c("Join Muschio Privilege (+100 Welcome Points)", "انضم لمسكيو بريفيلج (+١٠٠ نقطة ترحيبية)")}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AuthPage(props: { params: Promise<{ locale: "en" | "ar" }> }) {
  const params = use(props.params);
  return (
    <Suspense fallback={null}>
      <AuthPageInner locale={params.locale} />
    </Suspense>
  );
}
