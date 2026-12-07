import { useEffect, useState } from "react";
import {
  DEFAULT_STOREFRONT_POLICY,
  StorefrontPolicyConfig,
  StorefrontPolicyConfigSchema,
} from "@muschio/types";

export function AdminPolicySettings({ token }: { token?: string }) {
  const [policy, setPolicy] = useState<StorefrontPolicyConfig>(DEFAULT_STOREFRONT_POLICY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setLoaded(false);
    fetch("/api/v1/admin/policies", {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error?.message || "Could not load storefront policies.");
        }
        const parsed = StorefrontPolicyConfigSchema.safeParse(result.data);
        if (!parsed.success) throw new Error("Saved policy configuration is invalid.");
        setPolicy(parsed.data);
        setLoaded(true);
        setMessage("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setMessage(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token]);

  async function save() {
    const parsed = StorefrontPolicyConfigSchema.safeParse(policy);
    if (!parsed.success) {
      setMessage(parsed.error.issues[0]?.message || "Check policy settings.");
      return;
    }
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/admin/policies", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error?.message || "Could not save storefront policies.");
      }
      setPolicy(result.data);
      setMessage("Storefront policies saved.");
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not save storefront policies.",
      );
    } finally {
      setSaving(false);
    }
  }

  const fieldClass =
    "w-full rounded border border-neutral-300 bg-white p-2 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white";

  return (
    <section className="space-y-4 rounded border border-neutral-200 p-5 dark:border-neutral-800">
      <div>
        <h3 className="text-lg font-semibold">Order, Receipt & Recovery Policies</h3>
        <p className="text-sm text-neutral-500">
          Configure post-purchase permissions, return window rules, guest access expiry, and legal receipt metadata.
        </p>
      </div>

      <div className="grid gap-4 text-sm sm:grid-cols-2">
        <label className="space-y-1">
          <span>Legal Entity Name (English)</span>
          <input
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.legalEntityNameEn}
            onChange={(e) => setPolicy({ ...policy, legalEntityNameEn: e.target.value })}
          />
        </label>

        <label className="space-y-1">
          <span>Legal Entity Name (Arabic)</span>
          <input
            dir="rtl"
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.legalEntityNameAr}
            onChange={(e) => setPolicy({ ...policy, legalEntityNameAr: e.target.value })}
          />
        </label>

        <label className="space-y-1">
          <span>UAE VAT TRN (optional)</span>
          <input
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.companyTrn || ""}
            placeholder="Leave blank until registered TRN is issued"
            onChange={(e) => setPolicy({ ...policy, companyTrn: e.target.value })}
          />
        </label>

        <label className="space-y-1">
          <span>Return Window (days)</span>
          <input
            type="number"
            min="0"
            max="90"
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.returnWindowDays}
            onChange={(e) =>
              setPolicy({ ...policy, returnWindowDays: Number(e.target.value) || 0 })
            }
          />
        </label>

        <label className="space-y-1">
          <span>Guest Recovery Session TTL (hours)</span>
          <input
            type="number"
            min="1"
            max="168"
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.guestSessionExpiryHours}
            onChange={(e) =>
              setPolicy({
                ...policy,
                guestSessionExpiryHours: Math.max(1, Number(e.target.value) || 1),
              })
            }
          />
        </label>

        <label className="space-y-1">
          <span>Guest Email OTP Expiry (minutes)</span>
          <input
            type="number"
            min="5"
            max="120"
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.guestOtpExpiryMinutes}
            onChange={(e) =>
              setPolicy({
                ...policy,
                guestOtpExpiryMinutes: Math.max(5, Number(e.target.value) || 5),
              })
            }
          />
        </label>

        <label className="space-y-1">
          <span>Max Return Evidence Photos</span>
          <input
            type="number"
            min="0"
            max="12"
            className={fieldClass}
            disabled={loading || !loaded}
            value={policy.maxReturnEvidenceImages}
            onChange={(e) =>
              setPolicy({
                ...policy,
                maxReturnEvidenceImages: Math.max(0, Number(e.target.value) || 0),
              })
            }
          />
        </label>
      </div>

      <div className="space-y-2 pt-1 text-sm">
        <label className="flex items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={policy.allowGuestCancellationBeforeDispatch}
            disabled={loading || !loaded}
            onChange={(e) =>
              setPolicy({
                ...policy,
                allowGuestCancellationBeforeDispatch: e.target.checked,
              })
            }
          />
          Allow verified customers and guests to cancel before dispatch
        </label>

        <label className="flex items-center gap-3 font-medium">
          <input
            type="checkbox"
            checked={policy.allowGuestReturnsAfterDelivery}
            disabled={loading || !loaded}
            onChange={(e) =>
              setPolicy({
                ...policy,
                allowGuestReturnsAfterDelivery: e.target.checked,
              })
            }
          />
          Allow verified customers and guests to request returns after delivery
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={loading || saving || !token || !loaded}
          className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
          onClick={save}
        >
          {saving ? "Saving…" : "Save Policy Settings"}
        </button>
      </div>

      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
