import React, { useState } from "react";
import {
  ExternalLink,
  Truck,
  CheckCircle2,
  XCircle,
  PackageCheck,
  CreditCard,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

export interface AdminReturnRow {
  id: string;
  number: string;
  orderId: string;
  orderNumber: string;
  customer: string;
  item: string;
  itemsCount?: number;
  itemsSummary?: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPrice: number;
    condition?: string;
    disposition?: string;
  }>;
  reason: string;
  requestedAction: string;
  refundAmount: number | string | null;
  maxReturnValue?: number;
  trackingNumber: string;
  condition: string;
  disposition: string;
  status: string;
  rawOrder?: any;
  metadata?: {
    pickup?: {
      status?: string;
      address?: string;
      contactName?: string;
      contactPhone?: string;
      scheduledWindow?: string;
      carrier?: string;
      trackingNumber?: string;
      pickupReference?: string;
      failedReason?: string;
      rescheduledWindow?: string;
    };
    evidenceImages?: string[];
    customerDecisionNote?: string;
    internalNotes?: string;
    inspectionCompleted?: boolean;
    refundApproved?: boolean;
    approvedRefundAmount?: number;
    refundStatus?: string;
    refundMethod?: string;
    refundReference?: string;
    refundedAmount?: number;
    refundError?: string;
    voucherCode?: string;
  };
  date: string;
}

interface ReturnsWorkflowTabProps {
  token: string;
  returns: AdminReturnRow[];
  onRefresh: () => Promise<void> | void;
  onInspectOrder: (row: AdminReturnRow) => void;
  onToast?: (type: "return", title: string, message: string) => void;
}

export function ReturnsWorkflowTab({
  token,
  returns,
  onRefresh,
  onInspectOrder,
  onToast,
}: ReturnsWorkflowTabProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active modal mode for structured return actions
  const [pickupModalRow, setPickupModalRow] = useState<{
    row: AdminReturnRow;
    mode: "AUTHORIZE_PICKUP" | "FAILED_PICKUP" | "REJECT";
  } | null>(null);
  const [pickupAddress, setPickupAddress] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [scheduledWindow, setScheduledWindow] = useState("");
  const [pickupReference, setPickupReference] = useState("");
  const [failedReason, setFailedReason] = useState("");
  const [rescheduledWindow, setRescheduledWindow] = useState("");
  const [decisionNote, setDecisionNote] = useState("");

  // Inspection Modal
  const [inspectRow, setInspectRow] = useState<AdminReturnRow | null>(null);
  const [condition, setCondition] = useState<"PRISTINE_SEALED" | "OPENED_SPRAYED" | "DAMAGED_LEAKING">("PRISTINE_SEALED");
  const [disposition, setDisposition] = useState<"RESTOCK_SELLABLE" | "ALLOCATE_TESTER" | "QUARANTINE_DISPOSAL">("RESTOCK_SELLABLE");
  const [refundApproved, setRefundApproved] = useState(true);
  const [approvedRefundAmount, setApprovedRefundAmount] = useState("");
  const [inspectNotes, setInspectNotes] = useState("");
  const [inspectCustomerNote, setInspectCustomerNote] = useState("");

  // Refund Modal
  const [refundRow, setRefundRow] = useState<AdminReturnRow | null>(null);
  const [refundAction, setRefundAction] = useState<"REFUND" | "STORE_CREDIT">("REFUND");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [manualConfirmationReference, setManualConfirmationReference] = useState("");

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };

  const patchReturn = async (returnId: string, payload: Record<string, any>, toastTitle: string) => {
    setBusyId(returnId);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/v1/admin/returns/${returnId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Return update failed");
      }
      onToast?.("return", toastTitle, json.data?.returnNumber || "Return updated");
      await onRefresh();
      return true;
    } catch (err: any) {
      setErrorMsg(err?.message || "Return update failed");
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const openPickupModal = (row: AdminReturnRow, mode: "AUTHORIZE_PICKUP" | "FAILED_PICKUP" | "REJECT") => {
    const addr = row.rawOrder?.shippingAddress;
    setPickupModalRow({ row, mode });
    setPickupAddress(
      row.metadata?.pickup?.address ||
        (addr ? `${addr.addressLine1 || ""}, ${addr.city || ""}, ${addr.stateOrEmirate || "UAE"}`.replace(/^,\s*/, "") : "")
    );
    setContactName(row.metadata?.pickup?.contactName || addr?.fullName || row.customer || "");
    setContactPhone(row.metadata?.pickup?.contactPhone || addr?.phone || "");
    setScheduledWindow(row.metadata?.pickup?.scheduledWindow || "Tomorrow 14:00 - 18:00 UAE");
    setPickupReference(row.metadata?.pickup?.pickupReference || "");
    setFailedReason("");
    setRescheduledWindow("");
    setDecisionNote("");
  };

  const handlePickupModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupModalRow) return;
    const { row, mode } = pickupModalRow;

    if (mode === "AUTHORIZE_PICKUP") {
      const ok = await patchReturn(
        row.id,
        {
          status: row.status === "REQUESTED" ? "AUTHORIZED" : undefined,
          pickupStatus: "ARRANGED",
          pickupAddress: pickupAddress.trim(),
          contactName: contactName.trim(),
          contactPhone: contactPhone.trim(),
          scheduledWindow: scheduledWindow.trim(),
          pickupReference: pickupReference.trim() || undefined,
          customerDecisionNote: decisionNote.trim() || `Return authorized. Manual courier pickup arranged for ${scheduledWindow.trim()}.`,
        },
        "Return Authorized & Pickup Scheduled"
      );
      if (ok) setPickupModalRow(null);
      return;
    }

    if (mode === "FAILED_PICKUP") {
      const ok = await patchReturn(
        row.id,
        {
          status: row.status === "IN_TRANSIT" ? "AUTHORIZED" : undefined,
          pickupStatus: "FAILED_PICKUP",
          failedReason: failedReason.trim() || "Courier could not reach customer at scheduled pickup window",
          rescheduledWindow: rescheduledWindow.trim() || undefined,
          customerDecisionNote: decisionNote.trim() || `Pickup attempt failed: ${failedReason.trim()}. ${rescheduledWindow.trim() ? `Rescheduled for ${rescheduledWindow.trim()}.` : ""}`,
        },
        "Failed Pickup Recorded"
      );
      if (ok) setPickupModalRow(null);
      return;
    }

    if (mode === "REJECT") {
      const ok = await patchReturn(
        row.id,
        {
          status: "REJECTED",
          customerDecisionNote: decisionNote.trim() || "Return request declined under return policy guidelines.",
        },
        "Return Request Rejected"
      );
      if (ok) setPickupModalRow(null);
    }
  };

  const openInspectModal = (row: AdminReturnRow) => {
    setInspectRow(row);
    setCondition("PRISTINE_SEALED");
    setDisposition("RESTOCK_SELLABLE");
    setRefundApproved(true);
    setApprovedRefundAmount(String(row.metadata?.approvedRefundAmount || row.maxReturnValue || row.refundAmount || ""));
    setInspectNotes("");
    setInspectCustomerNote("");
  };

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectRow) return;
    setBusyId(inspectRow.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/admin/returns/inspect", {
        method: "POST",
        headers,
        body: JSON.stringify({
          returnRequestId: inspectRow.id,
          condition,
          disposition,
          refundApproved,
          approvedRefundAmount: refundApproved && approvedRefundAmount ? Number(approvedRefundAmount) : undefined,
          notes: inspectNotes.trim() || undefined,
          customerDecisionNote: inspectCustomerNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Inspection could not be saved");
      }
      onToast?.("return", "Warehouse Inspection Saved", `${condition} -> ${disposition}`);
      setInspectRow(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || "Inspection failed");
    } finally {
      setBusyId(null);
    }
  };

  const openRefundModal = (row: AdminReturnRow) => {
    setErrorMsg(null);
    setRefundRow(row);
    setRefundAction(row.requestedAction === "STORE_CREDIT" ? "STORE_CREDIT" : "REFUND");
    setRefundAmount(String(row.metadata?.approvedRefundAmount || row.maxReturnValue || row.refundAmount || ""));
    setRefundReason(`Return settlement for ${row.number}`);
    setManualConfirmationReference("");
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundRow) return;
    setBusyId(refundRow.id);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/admin/returns/refund", {
        method: "POST",
        headers,
        body: JSON.stringify({
          returnRequestId: refundRow.id,
          action: refundAction,
          refundAmount: refundAmount ? Number(refundAmount) : undefined,
          reason: refundReason.trim() || undefined,
          manualConfirmationReference: manualConfirmationReference.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Refund could not be processed");
      }
      onToast?.(
        "return",
        "Refund Settlement Recorded",
        json.data?.voucherCode
          ? `Voucher ${json.data.voucherCode} issued`
          : `Status: ${json.data?.status || "COMPLETED"}`
      );
      setRefundRow(null);
      await onRefresh();
    } catch (err: any) {
      setErrorMsg(err?.message || "Refund failed");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="font-serif text-lg text-neutral-900 dark:text-white font-light">
            Returns, Manual Collection &amp; Warehouse Inspection
          </h2>
          <p className="text-[11px] text-neutral-500">
            Returns require Authorization/Pickup → Warehouse Receipt → Physical Inspection before Restock or Refund. Only PRISTINE_SEALED + RESTOCK_SELLABLE restores sellable stock.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-2.5 py-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-600 dark:text-neutral-400 rounded">
            {returns.length} Return Cases
          </span>
          <button
            type="button"
            onClick={() => onRefresh()}
            className="p-1.5 border border-neutral-200 dark:border-neutral-800 rounded hover:bg-neutral-100 dark:hover:bg-neutral-900"
            title="Refresh Returns"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
          <AlertTriangle size={14} />
          <span>{errorMsg}</span>
        </div>
      )}

      {returns.length === 0 ? (
        <div className="p-10 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-500">
          No return requests in queue. Customer return requests from `/track` appear here for gated pickup &amp; inspection.
        </div>
      ) : (
        <div className="space-y-3">
          {returns.map((r) => {
            const pickup = r.metadata?.pickup;
            const refundStatus = r.metadata?.refundStatus;
            const inspected = Boolean(r.metadata?.inspectionCompleted || (r.condition && r.condition !== "PENDING"));
            const isBusy = busyId === r.id;

            return (
              <div
                key={r.id}
                data-testid={`return-card-${r.number}`}
                className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-xs text-neutral-900 dark:text-white">
                        {r.number}
                      </span>
                      <button
                        type="button"
                        onClick={() => onInspectOrder(r)}
                        className="font-mono text-xs text-accent hover:underline font-semibold flex items-center gap-1"
                      >
                        <span>{r.orderNumber}</span>
                        <ExternalLink size={11} />
                      </button>
                      <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded bg-neutral-900 text-white dark:bg-white dark:text-black">
                        {r.status}
                      </span>
                      {pickup?.status && (
                        <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                          Pickup: {pickup.status}
                        </span>
                      )}
                      {refundStatus && refundStatus !== "NONE" && (
                        <span className="px-2 py-0.5 text-[11px] font-mono rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          Settlement: {refundStatus}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                      <strong>{r.customer}</strong> • Requested: <strong>{r.requestedAction}</strong> • Submitted {r.date}
                    </p>
                  </div>

                  {/* Gated Lifecycle Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    {r.status === "REQUESTED" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openPickupModal(r, "AUTHORIZE_PICKUP")}
                          data-testid={`return-authorize-${r.number}`}
                          className="px-3 py-1.5 bg-black hover:bg-neutral-800 text-white dark:bg-white dark:text-black text-xs font-medium rounded flex items-center gap-1"
                        >
                          <Truck size={12} />
                          <span>Authorize &amp; Arrange Pickup</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openPickupModal(r, "REJECT")}
                          data-testid={`return-reject-${r.number}`}
                          className="px-3 py-1.5 border border-rose-300 text-rose-700 dark:border-rose-800 dark:text-rose-400 text-xs font-medium rounded flex items-center gap-1"
                        >
                          <XCircle size={12} />
                          <span>Reject</span>
                        </button>
                      </>
                    )}

                    {r.status === "AUTHORIZED" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            patchReturn(
                              r.id,
                              { status: "IN_TRANSIT", pickupStatus: "COLLECTED" },
                              "Pickup Marked Collected"
                            )
                          }
                          data-testid={`return-collect-${r.number}`}
                          className="px-3 py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-black text-xs font-medium rounded"
                        >
                          Mark Collected
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openPickupModal(r, "FAILED_PICKUP")}
                          className="px-3 py-1.5 border border-amber-400 text-amber-700 dark:text-amber-300 text-xs font-medium rounded"
                        >
                          Failed Pickup
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            patchReturn(
                              r.id,
                              { status: "RECEIVED_AT_WAREHOUSE", pickupStatus: "RECEIVED" },
                              "Marked Received at Warehouse"
                            )
                          }
                          data-testid={`return-receive-${r.number}`}
                          className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 text-xs font-medium rounded"
                        >
                          Mark Received at Warehouse
                        </button>
                      </>
                    )}

                    {r.status === "IN_TRANSIT" && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            patchReturn(
                              r.id,
                              { status: "RECEIVED_AT_WAREHOUSE", pickupStatus: "RECEIVED" },
                              "Marked Received at Warehouse"
                            )
                          }
                          data-testid={`return-receive-${r.number}`}
                          className="px-3 py-1.5 bg-black text-white dark:bg-white dark:text-black text-xs font-medium rounded flex items-center gap-1"
                        >
                          <PackageCheck size={12} />
                          <span>Mark Received at Warehouse</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openPickupModal(r, "FAILED_PICKUP")}
                          data-testid={`return-failed-pickup-${r.number}`}
                          className="px-3 py-1.5 border border-amber-400 text-amber-700 dark:text-amber-300 text-xs font-medium rounded"
                        >
                          Failed Pickup &amp; Reschedule
                        </button>
                      </>
                    )}

                    {(r.status === "RECEIVED_AT_WAREHOUSE" || r.status === "INSPECTING") && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openInspectModal(r)}
                          data-testid={`return-inspect-${r.number}`}
                          className="px-3 py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-black text-xs font-medium rounded flex items-center gap-1"
                        >
                          <CheckCircle2 size={12} />
                          <span>{inspected ? "Update Inspection" : "Inspect Return"}</span>
                        </button>
                        {inspected && r.metadata?.refundApproved !== false && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openRefundModal(r)}
                            data-testid={`return-refund-${r.number}`}
                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded flex items-center gap-1"
                          >
                            <CreditCard size={12} />
                            <span>Issue Refund / Credit</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Details Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-neutral-50 dark:bg-neutral-900/50 p-3 rounded border border-neutral-200 dark:border-neutral-800 text-xs">
                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-neutral-500 block">Returned Items &amp; Reason</span>
                    {Array.isArray(r.itemsSummary) && r.itemsSummary.length > 0 ? (
                      r.itemsSummary.map((it) => (
                        <div key={it.id} className="text-neutral-800 dark:text-neutral-200">
                          {it.name} × <strong>{it.quantity}</strong> ({it.unitPrice.toFixed(2)})
                        </div>
                      ))
                    ) : (
                      <div className="text-neutral-800 dark:text-neutral-200">{r.item}</div>
                    )}
                    <p className="text-neutral-500 italic">"{r.reason}"</p>
                    {Array.isArray(r.metadata?.evidenceImages) && r.metadata!.evidenceImages!.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {r.metadata!.evidenceImages!.map((img, i) => (
                          <a
                            key={i}
                            href={img}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[11px] text-accent underline font-mono"
                          >
                            Evidence #{i + 1}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-neutral-500 block">Manual Pickup Coordination</span>
                    {pickup ? (
                      <>
                        {pickup.scheduledWindow && <div>Window: <strong>{pickup.scheduledWindow}</strong></div>}
                        {pickup.rescheduledWindow && <div className="text-amber-700 dark:text-amber-300">Rescheduled: <strong>{pickup.rescheduledWindow}</strong></div>}
                        {pickup.address && <div className="text-neutral-600 dark:text-neutral-400">{pickup.address}</div>}
                        {pickup.pickupReference && <div className="font-mono">Ref: {pickup.pickupReference}</div>}
                        {pickup.failedReason && <div className="text-rose-600 dark:text-rose-400">Failed: {pickup.failedReason}</div>}
                      </>
                    ) : (
                      <div className="text-neutral-500">Not scheduled yet (Manual arrangement on Authorize)</div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <span className="font-mono text-[10px] uppercase text-neutral-500 block">Inspection &amp; Settlement</span>
                    <div>Condition: <strong className="font-mono">{r.condition}</strong></div>
                    <div>Disposition: <strong className="font-mono">{r.disposition}</strong></div>
                    {r.metadata?.approvedRefundAmount !== undefined && (
                      <div>Approved Cap: <strong className="font-mono">{Number(r.metadata.approvedRefundAmount).toFixed(2)}</strong></div>
                    )}
                    {r.metadata?.voucherCode && (
                      <div className="font-mono text-emerald-700 dark:text-emerald-400">Voucher: {r.metadata.voucherCode}</div>
                    )}
                    {r.metadata?.refundReference && (
                      <div className="font-mono text-neutral-600 dark:text-neutral-400">Ref: {r.metadata.refundReference}</div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pickup / Reject Modal */}
      {pickupModalRow && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handlePickupModalSubmit}
            className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg max-w-lg w-full p-5 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base text-neutral-900 dark:text-white">
                {pickupModalRow.mode === "AUTHORIZE_PICKUP"
                  ? `Authorize & Arrange Manual Pickup (${pickupModalRow.row.number})`
                  : pickupModalRow.mode === "FAILED_PICKUP"
                    ? `Record Failed Return Pickup (${pickupModalRow.row.number})`
                    : `Reject Return Request (${pickupModalRow.row.number})`}
              </h3>
              <button type="button" onClick={() => setPickupModalRow(null)} className="text-neutral-500 hover:text-black dark:hover:text-white">
                ✕
              </button>
            </div>

            {pickupModalRow.mode === "AUTHORIZE_PICKUP" && (
              <div className="space-y-3">
                <div>
                  <label className="block font-medium mb-1">Pickup Address</label>
                  <input
                    type="text"
                    required
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Contact Name</label>
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Contact Phone</label>
                    <input
                      type="text"
                      required
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium mb-1">Scheduled Pickup Window</label>
                    <input
                      type="text"
                      required
                      value={scheduledWindow}
                      onChange={(e) => setScheduledWindow(e.target.value)}
                      placeholder="e.g. Tomorrow 14:00-18:00"
                      className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Manual Pickup Reference</label>
                    <input
                      type="text"
                      value={pickupReference}
                      onChange={(e) => setPickupReference(e.target.value)}
                      placeholder="e.g. COURIER-UAE-901"
                      className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 font-mono"
                    />
                  </div>
                </div>
              </div>
            )}

            {pickupModalRow.mode === "FAILED_PICKUP" && (
              <div className="space-y-3">
                <div>
                  <label className="block font-medium mb-1">Failed Pickup Reason</label>
                  <input
                    type="text"
                    required
                    value={failedReason}
                    onChange={(e) => setFailedReason(e.target.value)}
                    placeholder="e.g. Customer unavailable during pickup slot"
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Rescheduled Pickup Window</label>
                  <input
                    type="text"
                    value={rescheduledWindow}
                    onChange={(e) => setRescheduledWindow(e.target.value)}
                    placeholder="e.g. Thu 10:00 - 14:00 UAE"
                    className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">Customer-Visible Decision Note</label>
              <input
                type="text"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Shared with customer on their Order Tracking timeline..."
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPickupModalRow(null)}
                className="px-3.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === pickupModalRow.row.id}
                data-testid="pickup-modal-submit"
                className="px-4 py-2 bg-black text-white dark:bg-white dark:text-black font-medium rounded"
              >
                Confirm &amp; Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspection Modal */}
      {inspectRow && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleInspectSubmit}
            className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg max-w-lg w-full p-5 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base text-neutral-900 dark:text-white">
                Warehouse Inspection ({inspectRow.number})
              </h3>
              <button type="button" onClick={() => setInspectRow(null)} className="text-neutral-500 hover:text-black dark:hover:text-white">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Physical Condition</label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as any)}
                  data-testid="inspect-condition-select"
                  className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                >
                  <option value="PRISTINE_SEALED">PRISTINE_SEALED (Factory cellophaned)</option>
                  <option value="OPENED_SPRAYED">OPENED_SPRAYED (Unsealed / Tester used)</option>
                  <option value="DAMAGED_LEAKING">DAMAGED_LEAKING (Broken / Leaking)</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Inventory Disposition</label>
                <select
                  value={disposition}
                  onChange={(e) => setDisposition(e.target.value as any)}
                  data-testid="inspect-disposition-select"
                  className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                >
                  <option value="RESTOCK_SELLABLE">RESTOCK_SELLABLE (Only restores sealed stock if Pristine)</option>
                  <option value="ALLOCATE_TESTER">ALLOCATE_TESTER (Move to tester stock)</option>
                  <option value="QUARANTINE_DISPOSAL">QUARANTINE_DISPOSAL (Write off)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <label className="flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={refundApproved}
                  onChange={(e) => setRefundApproved(e.target.checked)}
                />
                <span>Approve Refund / Store Credit</span>
              </label>
              <div>
                <label className="block font-medium mb-1">Approved Amount Cap</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={!refundApproved}
                  value={approvedRefundAmount}
                  onChange={(e) => setApprovedRefundAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">Internal Warehouse Note (Hidden from Customer)</label>
              <input
                type="text"
                value={inspectNotes}
                onChange={(e) => setInspectNotes(e.target.value)}
                placeholder="Internal grading note..."
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Customer-Visible Inspection Decision Note</label>
              <input
                type="text"
                value={inspectCustomerNote}
                onChange={(e) => setInspectCustomerNote(e.target.value)}
                placeholder="Shared on customer return timeline..."
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="px-3.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === inspectRow.id}
                data-testid="inspect-modal-submit"
                className="px-4 py-2 bg-black text-white dark:bg-white dark:text-black font-medium rounded"
              >
                Save Inspection
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Settlement Modal */}
      {refundRow && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRefundSubmit}
            className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg max-w-lg w-full p-5 space-y-4 shadow-xl text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-base text-neutral-900 dark:text-white">
                Settle Approved Return ({refundRow.number})
              </h3>
              <button type="button" onClick={() => setRefundRow(null)} className="text-neutral-500 hover:text-black dark:hover:text-white">
                ✕
              </button>
            </div>

            {errorMsg && (
              <div data-testid="return-refund-error" className="p-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle size={13} />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Settlement Method</label>
                <select
                  value={refundAction}
                  onChange={(e) => setRefundAction(e.target.value as any)}
                  data-testid="return-refund-method"
                  className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                >
                  <option value="REFUND">Original Payment / Manual COD Refund</option>
                  <option value="STORE_CREDIT">Issue Store Credit Voucher</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Refund Amount</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  data-testid="return-refund-amount"
                  className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 font-mono"
                />
              </div>
            </div>

            {refundAction === "REFUND" && (
              <div>
                <label className="block font-medium mb-1">Manual Payout Confirmation Reference (Required for COD / Non-Gateway)</label>
                <input
                  type="text"
                  value={manualConfirmationReference}
                  onChange={(e) => setManualConfirmationReference(e.target.value)}
                  placeholder="e.g. COD-BANK-PAYOUT-2026-01"
                  data-testid="return-manual-ref"
                  className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900 font-mono"
                />
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">Reason / Settlement Note</label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3 py-2 border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRefundRow(null)}
                className="px-3.5 py-2 border border-neutral-300 dark:border-neutral-700 rounded"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === refundRow.id}
                data-testid="return-refund-submit"
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-medium rounded"
              >
                Confirm Settlement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
