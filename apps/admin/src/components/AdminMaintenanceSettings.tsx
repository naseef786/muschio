import { useEffect, useState } from "react";
import type { MaintenanceStatus } from "@muschio/types";

export function AdminMaintenanceSettings({ token }: { token?: string }) {
  const [status, setStatus] = useState<MaintenanceStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetch("/api/v1/admin/maintenance", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error?.message || "Could not load maintenance status.");
        setStatus(result.data);
        setMessage("");
      })
      .catch((error) => {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Could not load maintenance status.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [token]);

  async function toggle() {
    if (!token || !status) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/v1/admin/maintenance", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !status.manualEnabled }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error?.message || "Could not change maintenance mode.");
      setStatus(result.data);
      setMessage(result.data.manualEnabled ? "Manual maintenance is on." : "Manual maintenance is off.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not change maintenance mode.");
    } finally {
      setSaving(false);
    }
  }

  const automaticReason = status?.reason === "database_unavailable"
    ? "The database is unavailable. The shop stays in maintenance until it recovers."
    : status?.reason === "catalog_empty"
      ? "No published products were found. The shop stays in maintenance until the catalog is ready."
      : null;

  return (
    <section className="space-y-4 rounded border border-neutral-200 p-5 dark:border-neutral-800">
      <div>
        <h3 className="text-lg font-semibold">Maintenance mode</h3>
        <p className="text-sm text-neutral-500">Show a maintenance screen to shoppers while keeping the admin console available.</p>
      </div>
      <p className="text-sm font-medium" role="status">
        {loading ? "Checking status…" : status?.enabled ? "Shopper screen: Maintenance" : "Shopper screen: Shop open"}
      </p>
      {automaticReason && <p className="text-sm text-amber-700 dark:text-amber-300">{automaticReason}</p>}
      <button
        type="button"
        aria-pressed={status?.manualEnabled ?? false}
        disabled={loading || saving || !status || !token}
        onClick={toggle}
        className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50 dark:bg-white dark:text-black"
      >
        {saving ? "Saving…" : status?.manualEnabled ? "Turn manual maintenance off" : "Turn manual maintenance on"}
      </button>
      {message && <p role="alert" className="text-sm">{message}</p>}
    </section>
  );
}
