import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  DEFAULT_PAYMENT_SETTINGS,
  ManageablePaymentMethod,
  PaymentSettingsConfig,
  StripeEnvironmentMode,
} from "@muschio/types";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  History,
  Loader2,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Truck,
} from "lucide-react";

interface AdminPaymentSettingsProps {
  token?: string;
  onToast?: (type: "order" | "system", title: string, message: string) => void;
}

const UAE_EMIRATES = [
  "Dubai",
  "Abu Dhabi",
  "Sharjah",
  "Ajman",
  "Umm Al Quwain",
  "Ras Al Khaimah",
  "Fujairah",
];

const METHOD_META: Record<
  ManageablePaymentMethod,
  { title: string; subtitle: string; icon: React.ReactNode; testId: string }
> = {
  CREDIT_CARD: {
    title: "Credit & Debit Cards",
    subtitle: "Visa, Mastercard, American Express via Stripe Hosted Checkout",
    icon: <CreditCard size={16} />,
    testId: "toggle-card",
  },
  APPLE_PAY: {
    title: "Apple Pay",
    subtitle: "Safari / iOS wallet option when HTTPS & Stripe domain verification are active",
    icon: <Smartphone size={16} />,
    testId: "toggle-apple-pay",
  },
  GOOGLE_PAY: {
    title: "Google Pay",
    subtitle: "Chrome / Android & saved Google cards when supported by Stripe & browser",
    icon: <Smartphone size={16} />,
    testId: "toggle-google-pay",
  },
  CASH_ON_DELIVERY: {
    title: "Cash on Delivery (COD)",
    subtitle: "UAE courier handover via doorstep POS card terminal or cash",
    icon: <Truck size={16} />,
    testId: "toggle-cod",
  },
};

export const AdminPaymentSettings: React.FC<AdminPaymentSettingsProps> = ({
  token,
  onToast,
}) => {
  const [settings, setSettings] = useState<PaymentSettingsConfig>(DEFAULT_PAYMENT_SETTINGS);
  const [availability, setAvailability] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [changeReason, setChangeReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSuspendModal, setConfirmSuspendModal] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  const onToastRef = useRef(onToast);
  onToastRef.current = onToast;

  const authHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  }, [token]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, healthRes] = await Promise.all([
        fetch("/api/v1/admin/payments/settings", { headers: authHeaders() }),
        fetch("/api/v1/admin/payments/health", { headers: authHeaders() }),
      ]);
      const settingsJson = await settingsRes.json().catch(() => null);
      const healthJson = await healthRes.json().catch(() => null);

      if (settingsRes.ok && settingsJson?.success && settingsJson.data?.settings) {
        setSettings(settingsJson.data.settings);
        setAvailability(settingsJson.data.availability || null);
        setHistory(Array.isArray(settingsJson.data.history) ? settingsJson.data.history : []);
      } else {
        setStatusBanner({
          type: "error",
          text: settingsJson?.error?.message || "Unable to load payment settings (SUPER_ADMIN required).",
        });
      }

      if (healthRes.ok && healthJson?.success) {
        setHealth(healthJson.data);
      }
    } catch (err: any) {
      setStatusBanner({
        type: "error",
        text: err?.message || "Failed to load payment configuration.",
      });
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    if (token) {
      loadAll();
    } else {
      setLoading(false);
    }
  }, [token, loadAll]);

  const wouldDisableAll =
    !settings.codEnabled &&
    (!settings.stripeEnabled ||
      (!settings.cardEnabled && !settings.applePayEnabled && !settings.googlePayEnabled));

  const persistSettings = async (bypassConfirm = false) => {
    if (wouldDisableAll && !bypassConfirm) {
      setConfirmSuspendModal(true);
      return;
    }

    setConfirmSuspendModal(false);
    setSaving(true);
    setStatusBanner(null);

    try {
      const res = await fetch("/api/v1/admin/payments/settings", {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          config: settings,
          expectedVersion: settings.version,
          reason: changeReason.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        const msg = json?.error?.message || `Failed to save payment settings (HTTP ${res.status})`;
        setStatusBanner({ type: "error", text: msg });
        onToastRef.current?.("system", "Payment Settings Error", msg);
        return;
      }

      setSettings(json.data.settings);
      setAvailability(json.data.availability);
      setChangeReason("");
      setStatusBanner({
        type: json.data.availability?.allDisabled ? "warning" : "success",
        text: json.data.availability?.allDisabled
          ? `Payment settings saved (v${json.data.settings.version}). WARNING: All checkout payment methods are now disabled.`
          : `Payment settings published (v${json.data.settings.version}). Storefront checkout updated immediately.`,
      });
      onToastRef.current?.(
        "order",
        "Payment Settings Updated",
        `Version v${json.data.settings.version} is active on storefront checkout.`,
      );
      await loadAll();
    } catch (err: any) {
      setStatusBanner({ type: "error", text: err?.message || "Save failed." });
    } finally {
      setSaving(false);
    }
  };

  const toggleEmirate = (emirate: string) => {
    setSettings((prev) => {
      const current = prev.codRules.eligibleEmirates || [];
      const exists = current.includes(emirate);
      return {
        ...prev,
        codRules: {
          ...prev.codRules,
          eligibleEmirates: exists
            ? current.filter((e) => e !== emirate)
            : [...current, emirate],
        },
      };
    });
  };

  if (loading) {
    return (
      <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded flex items-center gap-2 text-xs text-neutral-500">
        <Loader2 size={15} className="animate-spin" />
        <span>Loading payment configuration &amp; gateway health...</span>
      </div>
    );
  }

  return (
    <div data-testid="admin-payment-settings" className="space-y-6">
      {/* Header */}
      <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-neutral-200 dark:border-neutral-800">
          <div>
            <div className="flex items-center gap-2">
              <CreditCard size={18} className="text-accent" />
              <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-light">
                Payments → Payment Methods &amp; Gateway Ownership
              </h3>
              <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300">
                v{settings.version}
              </span>
            </div>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1">
              Control Stripe online payments, cards, digital wallets, Cash on Delivery rules, display order, and availability health without code deployments.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadAll()}
              className="px-3 py-2 text-xs border border-neutral-300 dark:border-neutral-700 rounded hover:bg-neutral-50 dark:hover:bg-neutral-900 flex items-center gap-1.5"
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              data-testid="payment-settings-save-btn"
              disabled={saving}
              onClick={() => persistSettings(false)}
              className="px-4 py-2 text-xs font-semibold bg-black text-white dark:bg-white dark:text-black rounded hover:opacity-90 disabled:opacity-50 flex items-center gap-1.5"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Save Payment Settings</span>
            </button>
          </div>
        </div>

        {statusBanner && (
          <div
            data-testid="payment-settings-banner"
            className={`p-3 rounded text-xs border flex items-start gap-2 ${
              statusBanner.type === "error"
                ? "bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-300"
                : statusBanner.type === "warning"
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
                  : "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
            }`}
          >
            {statusBanner.type === "error" ? (
              <ShieldAlert size={15} className="shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {wouldDisableAll && (
          <div
            data-testid="payment-all-disabled-warning"
            className="p-3.5 rounded bg-rose-500/10 border border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2.5"
          >
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Warning: All checkout payment methods will be unavailable.</p>
              <p className="mt-0.5 opacity-90">
                Shoppers can continue browsing products and saving bags, while checkout displays an unavailable notice until at least one method is re-enabled.
              </p>
            </div>
          </div>
        )}

        {/* Hierarchy + Master Stripe Toggle */}
        <div className="p-4 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Stripe Online Payments (Master Control)
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                    health?.stripeMode === "LIVE"
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : health?.stripeMode === "TEST"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
                  }`}
                >
                  ACTIVE: {health?.stripeMode || "UNCONFIGURED"}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                    health?.deploymentPaymentsEnabled
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                  }`}
                >
                  ENV SAFEGUARD: {health?.deploymentPaymentsEnabled ? "PAYMENTS_ENABLED=true" : "PAYMENTS_ENABLED=false"}
                </span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                Disabling pauses new Card, Apple Pay, and Google Pay checkouts immediately while keeping existing webhooks, pending settlement, and refunds active.
              </p>
            </div>
            <label className="flex items-center gap-2 cursor-pointer shrink-0 select-none">
              <input
                type="checkbox"
                data-testid="toggle-stripe-master"
                checked={settings.stripeEnabled}
                onChange={(e) => setSettings((s) => ({ ...s, stripeEnabled: e.target.checked }))}
                className="w-4 h-4 accent-black dark:accent-white"
              />
              <span className="text-xs font-semibold text-neutral-900 dark:text-white">
                {settings.stripeEnabled ? "Enabled" : "Disabled"}
              </span>
            </label>
          </div>

          <div className="pt-3 border-t border-neutral-200/80 dark:border-neutral-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-neutral-800 dark:text-neutral-200">
                  Stripe Key Environment Mode
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                    health?.testCredentialsConfigured
                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      : "bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
                  }`}
                >
                  TEST KEYS: {health?.testCredentialsConfigured ? "READY" : "MISSING"}
                </span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-mono rounded ${
                    health?.liveCredentialsConfigured
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                      : "bg-neutral-200 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400"
                  }`}
                >
                  LIVE KEYS: {health?.liveCredentialsConfigured ? "READY" : "MISSING"}
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 dark:text-neutral-400">
                Choose whether Stripe uses Test (`STRIPE_TEST_*`), Live (`STRIPE_LIVE_*`), or Auto by deployment. Live keys remain blocked outside production.
              </p>
            </div>
            <div
              data-testid="select-stripe-mode"
              role="group"
              aria-label="Stripe Key Environment Mode"
              className="inline-flex rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 p-0.5 shrink-0"
            >
              {(
                [
                  { value: "AUTO", label: "Auto (Env)" },
                  { value: "TEST", label: "Test Keys" },
                  { value: "LIVE", label: "Live Keys" },
                ] as { value: StripeEnvironmentMode; label: string }[]
              ).map((option) => {
                const active = (settings.stripeEnvironmentMode ?? "AUTO") === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    data-testid={`stripe-mode-${option.value.toLowerCase()}`}
                    onClick={() =>
                      setSettings((s) => ({
                        ...s,
                        stripeEnvironmentMode: option.value,
                      }))
                    }
                    className={`px-3 py-1.5 text-[11px] font-semibold rounded transition-colors ${
                      active
                        ? option.value === "LIVE"
                          ? "bg-emerald-600 text-white"
                          : option.value === "TEST"
                            ? "bg-amber-600 text-white"
                            : "bg-black dark:bg-white text-white dark:text-black"
                        : "text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Individual Method Toggles + Labels + Sort Order */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {(["CREDIT_CARD", "APPLE_PAY", "GOOGLE_PAY", "CASH_ON_DELIVERY"] as ManageablePaymentMethod[]).map(
            (method) => {
              const meta = METHOD_META[method];
              const enabledField =
                method === "CREDIT_CARD"
                  ? "cardEnabled"
                  : method === "APPLE_PAY"
                    ? "applePayEnabled"
                    : method === "GOOGLE_PAY"
                      ? "googlePayEnabled"
                      : "codEnabled";
              const isToggleOn = settings[enabledField];
              const isEffective = availability?.effective?.[method] ?? false;
              const pres = settings.methods[method];

              return (
                <div
                  key={method}
                  data-testid={`payment-card-${method}`}
                  className="p-4 border border-neutral-200 dark:border-neutral-800 rounded space-y-3 bg-white dark:bg-black/40"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 font-semibold text-neutral-900 dark:text-white">
                        {meta.icon}
                        <span>{meta.title}</span>
                        <span
                          className={`px-1.5 py-0.5 text-[10px] font-mono rounded ${
                            isEffective
                              ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-neutral-100 dark:bg-neutral-900 text-neutral-500"
                          }`}
                        >
                          {isEffective ? "LIVE AT CHECKOUT" : "INACTIVE"}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500">{meta.subtitle}</p>
                    </div>
                    <label className="flex items-center gap-1.5 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        data-testid={meta.testId}
                        checked={isToggleOn}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            [enabledField]: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-black dark:accent-white"
                      />
                      <span className="font-mono text-[11px]">{isToggleOn ? "ON" : "OFF"}</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] uppercase text-neutral-500 mb-0.5">
                        Label (EN)
                      </label>
                      <input
                        type="text"
                        value={pres.labelEn}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            methods: {
                              ...prev.methods,
                              [method]: { ...prev.methods[method], labelEn: e.target.value },
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase text-neutral-500 mb-0.5">
                        Label (AR)
                      </label>
                      <input
                        type="text"
                        dir="rtl"
                        value={pres.labelAr}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            methods: {
                              ...prev.methods,
                              [method]: { ...prev.methods[method], labelAr: e.target.value },
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] uppercase text-neutral-500 mb-0.5">
                        Description (EN)
                      </label>
                      <input
                        type="text"
                        value={pres.descriptionEn}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            methods: {
                              ...prev.methods,
                              [method]: { ...prev.methods[method], descriptionEn: e.target.value },
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] uppercase text-neutral-500 mb-0.5">
                        Display Order
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={pres.sortOrder}
                        onChange={(e) =>
                          setSettings((prev) => ({
                            ...prev,
                            methods: {
                              ...prev.methods,
                              [method]: {
                                ...prev.methods[method],
                                sortOrder: Math.max(1, Number(e.target.value) || 1),
                              },
                            },
                          }))
                        }
                        className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 text-xs font-mono"
                      />
                    </div>
                  </div>
                </div>
              );
            },
          )}
        </div>

        {/* Preferred Method + COD Rules + Audit Reason */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="p-4 border border-neutral-200 dark:border-neutral-800 rounded space-y-3">
            <h4 className="font-semibold text-neutral-900 dark:text-white uppercase tracking-wider text-[11px]">
              Cash on Delivery Eligibility Rules (UAE)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10px] uppercase text-neutral-500 mb-1">
                  Min Order (AED)
                </label>
                <input
                  type="number"
                  min={0}
                  data-testid="cod-min-order-input"
                  value={settings.codRules.minOrderAed ?? ""}
                  placeholder="No min"
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      codRules: {
                        ...s.codRules,
                        minOrderAed: e.target.value === "" ? null : Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-neutral-500 mb-1">
                  Max Order (AED)
                </label>
                <input
                  type="number"
                  min={0}
                  data-testid="cod-max-order-input"
                  value={settings.codRules.maxOrderAed ?? ""}
                  placeholder="No cap"
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      codRules: {
                        ...s.codRules,
                        maxOrderAed: e.target.value === "" ? null : Number(e.target.value),
                      },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-neutral-500 mb-1">
                  COD Fee (AED)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.codRules.serviceChargeAed}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      codRules: {
                        ...s.codRules,
                        serviceChargeAed: Math.max(0, Number(e.target.value) || 0),
                      },
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] uppercase text-neutral-500 mb-1.5">
                Eligible Emirates ({settings.codRules.eligibleEmirates.length === 0 ? "All UAE" : `${settings.codRules.eligibleEmirates.length} selected`})
              </label>
              <div className="flex flex-wrap gap-1.5">
                {UAE_EMIRATES.map((em) => {
                  const active = settings.codRules.eligibleEmirates.includes(em);
                  return (
                    <button
                      key={em}
                      type="button"
                      onClick={() => toggleEmirate(em)}
                      className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                        active
                          ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white"
                          : "border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400"
                      }`}
                    >
                      {em}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="p-4 border border-neutral-200 dark:border-neutral-800 rounded space-y-3">
            <h4 className="font-semibold text-neutral-900 dark:text-white uppercase tracking-wider text-[11px]">
              Checkout Default, Suspension Message &amp; Change Audit
            </h4>
            <div>
              <label className="block text-[10px] uppercase text-neutral-500 mb-1">
                Default Preferred Method (When Eligible)
              </label>
              <select
                value={settings.preferredMethod}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    preferredMethod: e.target.value as ManageablePaymentMethod,
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
              >
                <option value="CREDIT_CARD">Credit / Debit Card</option>
                <option value="APPLE_PAY">Apple Pay</option>
                <option value="GOOGLE_PAY">Google Pay</option>
                <option value="CASH_ON_DELIVERY">Cash on Delivery</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] uppercase text-neutral-500 mb-1">
                  Unavailable Notice (EN)
                </label>
                <input
                  type="text"
                  placeholder="Optional custom pause message"
                  value={settings.suspendCheckoutReasonEn}
                  onChange={(e) => setSettings((s) => ({ ...s, suspendCheckoutReasonEn: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase text-neutral-500 mb-1">
                  Change Reason (Audit Log)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Enable Stripe Test Mode"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Gateway Health Panel (Masked - Never Exposes Secrets) */}
        {health && (
          <div
            data-testid="payment-health-panel"
            className="p-4 border border-neutral-200 dark:border-neutral-800 rounded space-y-3 bg-neutral-50/40 dark:bg-neutral-900/30 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-accent" />
                Payment Configuration Health (Secrets Redacted)
              </span>
              <span className="font-mono text-[11px] text-neutral-500">
                Active: <strong>{health.stripeMode}</strong> (Setting:{" "}
                <strong>{health.stripeRequestedMode || settings.stripeEnvironmentMode || "AUTO"}</strong>) ·
                Online Operational:{" "}
                <strong>{health.onlinePaymentsOperational ? "YES" : "NO"}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
              <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black/40">
                <span className="text-neutral-500 block">Test Keys (STRIPE_TEST_*)</span>
                <span className="font-mono font-semibold">
                  {health.testCredentialsConfigured
                    ? "Ready"
                    : health.testSecretKeyPresent || health.testWebhookSecretPresent
                      ? "Partial / Invalid"
                      : "Missing"}
                </span>
              </div>
              <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black/40">
                <span className="text-neutral-500 block">Live Keys (STRIPE_LIVE_*)</span>
                <span className="font-mono font-semibold">
                  {health.liveCredentialsConfigured
                    ? health.liveBlockedOutsideProduction
                      ? "Set (Blocked Non-Prod)"
                      : "Ready"
                    : health.liveSecretKeyPresent || health.liveWebhookSecretPresent
                      ? "Partial / Invalid"
                      : "Missing"}
                </span>
              </div>
              <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black/40">
                <span className="text-neutral-500 block">Latest Webhook</span>
                <span className="font-mono font-semibold truncate block">
                  {health.latestWebhook ? `${health.latestWebhook.eventId} (${health.latestWebhook.processed ? "OK" : "ERR"})` : "None recorded"}
                </span>
              </div>
              <div className="p-2.5 rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black/40">
                <span className="text-neutral-500 block">Latest Captured / Refund</span>
                <span className="font-mono font-semibold truncate block">
                  {health.latestCapturedPayment
                    ? `${health.latestCapturedPayment.amount} ${health.latestCapturedPayment.currency}`
                    : health.refundProcessingOperational
                      ? "Ready (Stripe Keys Set)"
                      : "Manual COD Only"}
                </span>
              </div>
            </div>

            {Array.isArray(health.warnings) && health.warnings.length > 0 && (
              <ul className="space-y-1 text-[11px] text-amber-800 dark:text-amber-300 list-disc ps-4">
                {health.warnings.map((w: string, idx: number) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Recent Configuration History */}
        {history.length > 0 && (
          <div className="pt-2 space-y-2 text-xs">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
              <History size={13} />
              Recent Payment Configuration Changes
            </span>
            <div className="space-y-1 max-h-40 overflow-y-auto">
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="px-3 py-2 border border-neutral-200 dark:border-neutral-800 rounded flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono"
                >
                  <span>
                    v{item.version} · {item.adminEmail || "Admin"}
                    {item.changedMethods?.length ? ` · Changed: ${item.changedMethods.join(", ")}` : ""}
                    {item.reason ? ` · "${item.reason}"` : ""}
                  </span>
                  <span className="text-neutral-500">
                    {new Date(item.createdAt).toLocaleString("en-GB")}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Confirmation dialog when disabling ALL payment methods */}
      {confirmSuspendModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded max-w-md w-full p-5 space-y-4 text-xs">
            <div className="flex items-start gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle size={18} className="shrink-0 mt-0.5" />
              <div>
                <h4 className="font-semibold text-sm">Confirm Disabling All Payment Methods</h4>
                <p className="mt-1 text-neutral-600 dark:text-neutral-300 leading-relaxed">
                  You are about to disable every payment method at checkout. Customers will not be able to place new orders until you re-enable at least one method.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmSuspendModal(false)}
                className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 rounded"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="confirm-disable-all-payments-btn"
                onClick={() => persistSettings(true)}
                className="px-3.5 py-1.5 bg-rose-600 text-white rounded font-semibold"
              >
                Confirm Suspend Checkout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

