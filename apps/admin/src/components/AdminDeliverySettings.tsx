import { useEffect, useState } from "react";
import { DEFAULT_DELIVERY_SETTINGS, DeliverySettings, DeliverySettingsSchema } from "@muschio/types";

export function AdminDeliverySettings({ token }: { token?: string }) {
  const [settings, setSettings] = useState<DeliverySettings>(DEFAULT_DELIVERY_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    setLoading(true);
    setLoaded(false);
    fetch("/api/v1/admin/delivery/settings", { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error?.message || "Could not load delivery settings.");
        const parsed = DeliverySettingsSchema.safeParse(result.data);
        if (!parsed.success) throw new Error("Saved delivery settings are invalid.");
        setSettings(parsed.data);
        setLoaded(true);
        setMessage("");
      })
      .catch((error) => { if (!controller.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [token]);

  async function save() {
    const parsed = DeliverySettingsSchema.safeParse(settings);
    if (!parsed.success) { setMessage(parsed.error.issues[0]?.message || "Check delivery settings."); return; }
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/admin/delivery/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(parsed.data),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error?.message || "Could not save delivery settings.");
      setSettings(result.data);
      setMessage("Delivery settings saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save delivery settings.");
    } finally { setSaving(false); }
  }

  const fieldClass = "w-full rounded border border-neutral-300 bg-white p-2 text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-white";
  return (
    <section className="space-y-4 rounded border border-neutral-200 p-5 dark:border-neutral-800">
      <div>
        <h3 className="text-lg font-semibold">Delivery settings</h3>
        <p className="text-sm text-neutral-500">Manage UAE delivery options and prices used at checkout. This does not book a courier.</p>
      </div>
      <label className="flex items-center gap-3 text-sm font-medium">
        <input type="checkbox" checked={settings.enabled} disabled={loading || !loaded} onChange={(event) => setSettings({ ...settings, enabled: event.target.checked })} />
        Enable delivery at checkout
      </label>
      {settings.rules.map((rule, index) => {
        const update = (change: Partial<typeof rule>) => setSettings({ ...settings, rules: settings.rules.map((item, i) => i === index ? { ...item, ...change } : item) });
        return (
          <div key={index} className="grid gap-3 rounded border border-neutral-200 p-4 text-sm dark:border-neutral-800 sm:grid-cols-2">
            <label>Service ID<input className={fieldClass} value={rule.id} onChange={(e) => update({ id: e.target.value })} /></label>
            <label>Country<input className={fieldClass} value="United Arab Emirates" disabled /></label>
            <label>English name<input className={fieldClass} value={rule.name} onChange={(e) => update({ name: e.target.value })} /></label>
            <label>Arabic name<input className={fieldClass} dir="rtl" value={rule.nameAr} onChange={(e) => update({ nameAr: e.target.value })} /></label>
            <label>Fee (fils)<input className={fieldClass} type="number" min="0" step="1" value={rule.feeFils} onChange={(e) => update({ feeFils: e.target.value === "" ? NaN : Number(e.target.value) })} /></label>
            <label>Free above (fils; optional)<input className={fieldClass} type="number" min="0" step="1" value={rule.freeAboveFils ?? ""} onChange={(e) => update({ freeAboveFils: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
            <label>Minimum business days<input className={fieldClass} type="number" min="1" step="1" value={rule.minBusinessDays} onChange={(e) => update({ minBusinessDays: e.target.value === "" ? NaN : Number(e.target.value) })} /></label>
            <label>Maximum business days<input className={fieldClass} type="number" min="1" step="1" value={rule.maxBusinessDays} onChange={(e) => update({ maxBusinessDays: e.target.value === "" ? NaN : Number(e.target.value) })} /></label>
            <button type="button" className="text-start text-red-600" onClick={() => setSettings({ ...settings, rules: settings.rules.filter((_, i) => i !== index) })}>Remove service</button>
          </div>
        );
      })}
      <p className="text-xs text-neutral-500">100 fils = AED 1. A zero fee is free for every order, regardless of the threshold.</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={loading} className="rounded border px-4 py-2 text-sm" onClick={() => setSettings({ ...settings, rules: [...settings.rules, { ...DEFAULT_DELIVERY_SETTINGS.rules[0]!, id: "", name: "", nameAr: "" }] })}>Add service</button>
        <button type="button" disabled={loading || saving || !token || !loaded} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black" onClick={save}>{saving ? "Saving…" : "Save delivery settings"}</button>
      </div>
      {message && <p role="status" className="text-sm">{message}</p>}
    </section>
  );
}
