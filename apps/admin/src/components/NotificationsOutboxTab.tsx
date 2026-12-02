import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Mail, AlertTriangle, CheckCircle2, RotateCcw, Play } from "lucide-react";

interface OutboxJobRow {
  id: string;
  eventKey: string;
  orderId?: string | null;
  orderNumber?: string | null;
  eventType: string;
  locale: string;
  recipientEmail?: string | null;
  subject?: string | null;
  state: string;
  attemptCount: number;
  maxAttempts: number;
  provider?: string | null;
  providerMessageId?: string | null;
  lastError?: string | null;
  sentAt?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
}

export function NotificationsOutboxTab({
  token,
  onToast,
}: {
  token: string;
  onToast?: (type: "system" | "order", title: string, message: string) => void;
}) {
  const [jobs, setJobs] = useState<OutboxJobRow[]>([]);
  const [emailStatus, setEmailStatus] = useState<any>(null);
  const [webhookConfigured, setWebhookConfigured] = useState<any>(null);
  const [stateFilter, setStateFilter] = useState<string>("");
  const [orderSearch, setOrderSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({ limit: "100" });
      if (stateFilter) qs.set("state", stateFilter);
      if (orderSearch.trim()) qs.set("orderNumber", orderSearch.trim());
      const res = await fetch(`/api/v1/admin/notifications?${qs.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to load notifications log");
      }
      setJobs(json.data?.jobs || []);
      setEmailStatus(json.data?.emailStatus || null);
      setWebhookConfigured(json.data?.webhookConfigured || null);
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to fetch delivery log");
    } finally {
      setLoading(false);
    }
  }, [token, stateFilter, orderSearch]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const handleRetry = async (jobId: string) => {
    setBusyId(jobId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/notifications/${jobId}/retry`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: "{}",
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Retry failed");
      }
      onToast?.("system", "Notification Retried", `Job state: ${json.data?.state || "UPDATED"}`);
      await loadJobs();
    } catch (err: any) {
      setErrorMsg(err?.message || "Retry failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleProcessQueue = async () => {
    setBusyId("ALL");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/internal/notifications/process", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ limit: 30 }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Queue processing failed");
      }
      onToast?.("system", "Outbox Processed", `Processed ${json.data?.count || 0} queued notification(s).`);
      await loadJobs();
    } catch (err: any) {
      setErrorMsg(err?.message || "Queue processing failed");
    } finally {
      setBusyId(null);
    }
  };

  const stateBadgeClass = (state: string) => {
    switch (state) {
      case "DELIVERED":
        return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
      case "PROVIDER_ACCEPTED":
        return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300";
      case "BOUNCED":
      case "FAILED":
        return "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300";
      case "QUEUED":
      case "SENDING":
        return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
      default:
        return "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300";
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="font-serif text-lg text-neutral-900 dark:text-white font-light">
            Transactional Email Outbox &amp; Delivery Audit
          </h2>
          <p className="text-[11px] text-neutral-500">
            Tracks Queued → Provider Accepted → Webhook Confirmed Delivered / Bounced with safe idempotent retries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyId === "ALL"}
            onClick={handleProcessQueue}
            data-testid="admin-notif-process-queue"
            className="px-3 py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-black text-xs font-medium rounded flex items-center gap-1.5 disabled:opacity-50"
          >
            <Play size={12} />
            <span>Process Due Queue</span>
          </button>
          <button
            type="button"
            onClick={() => void loadJobs()}
            className="p-2 border border-neutral-200 dark:border-neutral-800 rounded hover:bg-neutral-100 dark:hover:bg-neutral-900"
            title="Refresh Delivery Log"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* Diagnostics Banner */}
      {emailStatus && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded">
            <span className="font-mono text-[10px] uppercase text-neutral-500 block">Active Transport</span>
            <span className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 mt-1">
              <Mail size={13} />
              {emailStatus.configured ? `${String(emailStatus.provider).toUpperCase()} Configured` : "Simulation / Unconfigured"}
            </span>
          </div>
          <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded">
            <span className="font-mono text-[10px] uppercase text-neutral-500 block">Sender / Reply-To</span>
            <span className="font-mono text-[11px] text-neutral-800 dark:text-neutral-200 block truncate mt-1">
              {emailStatus.from}
            </span>
            <span className="font-mono text-[10px] text-neutral-500 block truncate">
              Reply-To: {emailStatus.replyTo || "concierge@muschio.ae"}
            </span>
          </div>
          <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded">
            <span className="font-mono text-[10px] uppercase text-neutral-500 block">Signed Delivery Webhooks</span>
            <span className="font-semibold text-neutral-900 dark:text-white flex items-center gap-1.5 mt-1">
              {webhookConfigured?.sendgrid || webhookConfigured?.hmac ? (
                <>
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  <span>Verification Enabled</span>
                </>
              ) : (
                <>
                  <AlertTriangle size={13} className="text-amber-600" />
                  <span>Webhook Key Not Configured</span>
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <input
          type="text"
          value={orderSearch}
          onChange={(e) => setOrderSearch(e.target.value)}
          placeholder="Filter by order # (e.g. MSC-2026-...)"
          className="px-3 py-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 rounded w-64"
        />
        <select
          value={stateFilter}
          onChange={(e) => setStateFilter(e.target.value)}
          className="px-3 py-1.5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 rounded"
        >
          <option value="">All Delivery States</option>
          <option value="FAILED">FAILED</option>
          <option value="BOUNCED">BOUNCED</option>
          <option value="QUEUED">QUEUED</option>
          <option value="PROVIDER_ACCEPTED">PROVIDER_ACCEPTED</option>
          <option value="DELIVERED">DELIVERED</option>
          <option value="SKIPPED">SKIPPED</option>
        </select>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs rounded">
          {errorMsg}
        </div>
      )}

      <div className="overflow-x-auto border border-neutral-200 dark:border-neutral-800 rounded bg-white dark:bg-neutral-950">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 font-mono text-[10px] uppercase text-neutral-500">
              <th className="p-3">Time</th>
              <th className="p-3">Event</th>
              <th className="p-3">Order</th>
              <th className="p-3">Recipient</th>
              <th className="p-3">State</th>
              <th className="p-3">Attempts</th>
              <th className="p-3">Provider / Message ID</th>
              <th className="p-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-neutral-500">
                  No notification delivery records found.
                </td>
              </tr>
            ) : (
              jobs.map((job) => (
                <tr key={job.id} data-testid={`admin-notif-row-${job.id}`}>
                  <td className="p-3 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                    {new Date(job.createdAt).toLocaleString("en-GB")}
                  </td>
                  <td className="p-3 font-mono font-semibold text-neutral-900 dark:text-white">
                    {job.eventType} ({job.locale.toUpperCase()})
                  </td>
                  <td className="p-3 font-mono">{job.orderNumber || "—"}</td>
                  <td className="p-3 truncate max-w-[180px]" title={job.recipientEmail || ""}>
                    {job.recipientEmail || "—"}
                  </td>
                  <td className="p-3">
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${stateBadgeClass(job.state)}`}>
                      {job.state}
                    </span>
                    {job.lastError && (
                      <div className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 max-w-[220px] truncate" title={job.lastError}>
                        {job.lastError}
                      </div>
                    )}
                  </td>
                  <td className="p-3 font-mono">
                    {job.attemptCount}/{job.maxAttempts}
                  </td>
                  <td className="p-3 font-mono text-[10px] text-neutral-600 dark:text-neutral-400 max-w-[200px] truncate" title={job.providerMessageId || ""}>
                    {job.provider || "—"} {job.providerMessageId ? `• ${job.providerMessageId}` : ""}
                  </td>
                  <td className="p-3">
                    {job.state !== "DELIVERED" && (
                      <button
                        type="button"
                        disabled={busyId === job.id}
                        onClick={() => void handleRetry(job.id)}
                        data-testid={`admin-notif-retry-${job.id}`}
                        className="px-2.5 py-1 border border-neutral-300 dark:border-neutral-700 rounded hover:border-black dark:hover:border-white text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                      >
                        <RotateCcw size={11} />
                        <span>Retry</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
