import React, { useState, useEffect } from "react";
import {
  X,
  Printer,
  Copy,
  Check,
  Truck,
  CreditCard,
  Package,
  MessageSquare,
  Mail,
  ExternalLink,
  User,
  MapPin,
  AlertCircle,
  Phone,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";

export interface OrderDetailModalProps {
  order: any | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateStatus: (orderId: string, status: string, trackingNumber?: string, carrier?: string, reason?: string) => Promise<any>;
  onResendNotification: (orderId: string, channel: "whatsapp" | "email") => Promise<void>;
  onOrderRefunded?: (orderId: string, refundData: any) => void;
}

const ORDER_STEPS = [
  { key: "PENDING", label: "Placed", desc: "Order initiated" },
  { key: "PAID", label: "Paid", desc: "Payment captured" },
  { key: "FULFILLING", label: "Packaging", desc: "Sealed & insulated" },
  { key: "SHIPPED", label: "In Transit", desc: "Climate courier dispatch" },
  { key: "DELIVERED", label: "Delivered", desc: "Handover completed" },
];

const getStoredAdminToken = (): string | undefined => {
  const stored = localStorage.getItem("muschio_admin_auth") || sessionStorage.getItem("muschio_admin_auth");
  if (!stored) return undefined;
  try {
    return JSON.parse(stored)?.token;
  } catch {
    return undefined;
  }
};

export const OrderDetailModal: React.FC<OrderDetailModalProps> = ({
  order,
  isOpen,
  onClose,
  onUpdateStatus,
  onResendNotification,
  onOrderRefunded,
}) => {
  const [detailedOrder, setDetailedOrder] = useState<any>(order);

  useEffect(() => {
    setDetailedOrder(order);
    if (!isOpen || !order?.id) return;
    const token = getStoredAdminToken();

    fetch(`/api/v1/admin/orders/${order.id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          setDetailedOrder(json.data);
        }
      })
      .catch(() => null);
  }, [isOpen, order?.id]);

  const activeOrder = detailedOrder || order || {};

  const [copiedId, setCopiedId] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>(activeOrder.status || "PENDING");
  useEffect(() => {
    if (isOpen && activeOrder.status) setSelectedStatus(activeOrder.status);
  }, [isOpen, order?.id, activeOrder.status]);
  const [carrier, setCarrier] = useState<string>(
    activeOrder.fulfillments?.[0]?.shipments?.[0]?.carrier || "DHL_EXPRESS"
  );
  const [trackingNumber, setTrackingNumber] = useState<string>(
    activeOrder.fulfillments?.[0]?.shipments?.[0]?.trackingNumber || ""
  );
  const [adminNote, setAdminNote] = useState<string>("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [customerLink, setCustomerLink] = useState("");
  const [customerLinkError, setCustomerLinkError] = useState("");
  const [customerLinkBusy, setCustomerLinkBusy] = useState(false);
  useEffect(() => {
    setCustomerLink("");
    setCustomerLinkError("");
  }, [order?.id, isOpen]);

  // Refund Management State
  const [showRefundSection, setShowRefundSection] = useState(false);
  const [refundAction, setRefundAction] = useState<"REFUND" | "STORE_CREDIT">("REFUND");
  const [refundAmountInput, setRefundAmountInput] = useState<string>(String(activeOrder.totalAmount || activeOrder.amount || 0));
  const [refundReason, setRefundReason] = useState<string>("7-day guarantee return resolution");
  const [manualConfirmationReference, setManualConfirmationReference] = useState<string>("");
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundFeedback, setRefundFeedback] = useState<string | null>(null);

  // Lifecycle Review, Delivery Attempts & Notes State
  const [cancelReviewReason, setCancelReviewReason] = useState<string>("");
  const [deliveryOutcome, setDeliveryOutcome] = useState<"FAILED_ATTEMPT" | "RETURNED_TO_SENDER" | "RESCHEDULED">("FAILED_ATTEMPT");
  const [deliveryReason, setDeliveryReason] = useState<string>("");
  const [rescheduledNote, setRescheduledNote] = useState<string>("");
  const [agentName, setAgentName] = useState<string>("");
  const [agentPhone, setAgentPhone] = useState<string>("");
  const [agentVehicle, setAgentVehicle] = useState<string>("");
  const [agentWindow, setAgentWindow] = useState<string>("");
  const [agentNote, setAgentNote] = useState<string>("");
  const [agentBusy, setAgentBusy] = useState(false);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const [noteInput, setNoteInput] = useState<string>("");
  const [noteIsInternal, setNoteIsInternal] = useState<boolean>(true);
  const [noteBusy, setNoteBusy] = useState(false);
  const [codCollectRef, setCodCollectRef] = useState<string>("");
  const [codCollectBusy, setCodCollectBusy] = useState(false);

  // Billing Documents State
  const [billingDocs, setBillingDocs] = useState<any[]>([]);
  const [billingCompliance, setBillingCompliance] = useState<any>(null);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingBusy, setBillingBusy] = useState(false);
  const [billingFeedback, setBillingFeedback] = useState<string | null>(null);

  const loadBillingDocuments = async (targetOrderId?: string) => {
    const id = targetOrderId || activeOrder?.id;
    if (!id) return;
    setBillingLoading(true);
    try {
      const token = getStoredAdminToken();
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(id)}/documents`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        cache: "no-store",
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && json.data) {
        setBillingDocs(Array.isArray(json.data.documents) ? json.data.documents : []);
        setBillingCompliance(json.data.compliance || null);
      }
    } catch {
      // ignore fetch errors for non-blocking panel
    } finally {
      setBillingLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !order?.id) return;
    void loadBillingDocuments(order.id);
  }, [isOpen, order?.id]);

  const handleOpenBillingPdf = async (doc: any, download: boolean) => {
    const token = getStoredAdminToken();
    if (!token) {
      setBillingFeedback("Sign in again to access billing documents.");
      return;
    }
    setBillingFeedback(null);
    const url = `/api/v1/admin/orders/${encodeURIComponent(activeOrder.id)}/documents/${encodeURIComponent(doc.id)}/pdf${download ? "?download=1" : ""}`;
    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error?.message || "Could not load billing PDF.");
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      if (download) {
        const a = document.createElement("a");
        a.href = objectUrl;
        a.download = `Muschio-${String(doc.documentNumber || "document").replace(/[^A-Za-z0-9_-]/g, "")}.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);
      } else {
        window.open(objectUrl, "_blank", "noopener,noreferrer");
        setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
      }
    } catch (err: any) {
      setBillingFeedback(err?.message || "Could not open billing PDF.");
    }
  };

  const handleIssueBillingDoc = async (documentType: "ORDER_INVOICE" | "PAYMENT_RECEIPT") => {
    if (billingBusy || !activeOrder?.id) return;
    setBillingBusy(true);
    setBillingFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(activeOrder.id)}/documents/issue`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({ documentType }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Could not issue billing document.");
      }
      setBillingFeedback(
        json.data?.document?.status === "BLOCKED"
          ? `Document blocked: ${json.data.document.blockerMessage || "Missing required data."}`
          : `${json.data?.document?.documentNumber || "Document"} ready.`,
      );
      await loadBillingDocuments(activeOrder.id);
    } catch (err: any) {
      setBillingFeedback(err?.message || "Could not issue billing document.");
    } finally {
      setBillingBusy(false);
    }
  };

  const handleResendDocumentEmail = async (doc: any) => {
    if (billingBusy || !activeOrder?.id) return;
    setBillingBusy(true);
    setBillingFeedback(null);
    try {
      const res = await fetch("/api/v1/admin/orders/notify", {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          orderId: activeOrder.id,
          channels: ["email"],
          messageType: "confirmation",
          documentId: doc.id,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Could not resend document email.");
      }
      setBillingFeedback(`Queued email resend with ${doc.documentNumber}.`);
    } catch (err: any) {
      setBillingFeedback(err?.message || "Could not resend document email.");
    } finally {
      setBillingBusy(false);
    }
  };

  const orderNum = activeOrder.orderNumber || activeOrder.number || activeOrder.id;
  const clientName =
    activeOrder.shippingAddress?.fullName ||
    activeOrder.customerName ||
    activeOrder.customer?.name ||
    activeOrder.customer ||
    "Client";
  const clientEmail =
    activeOrder.shippingAddress?.email ||
    activeOrder.customerEmail ||
    activeOrder.customer?.email ||
    activeOrder.guestEmail ||
    "";
  const clientPhone =
    activeOrder.shippingAddress?.phone ||
    activeOrder.customerPhone ||
    activeOrder.customer?.phone ||
    "";
  const address = activeOrder.shippingAddress || {};
  const items = Array.isArray(activeOrder.items) ? activeOrder.items : [];
  const payments = Array.isArray(activeOrder.payments) ? activeOrder.payments : [];
  const primaryPayment = payments[0] || null;
  const paymentEvent = (primaryPayment?.events?.[0]?.payload as any) || (activeOrder.events?.find((e: any) => e.eventName === "ORDER_PAID")?.payload as any) || null;
  const cardBrand = paymentEvent?.cardBrand || null;
  const cardLast4 = paymentEvent?.cardLast4 || null;
  const cardHolder = paymentEvent?.cardHolder || null;
  const receiptUrl = paymentEvent?.receiptUrl || null;
  const transactionId = paymentEvent?.transactionId || primaryPayment?.gatewayReference || null;
  const paymentDate = paymentEvent?.paidAt || primaryPayment?.updatedAt || primaryPayment?.createdAt || null;
  const shipment = activeOrder.fulfillments?.[0]?.shipments?.[0] || null;

  const currency = activeOrder.currency || "AED";
  const totalAmount = Number(activeOrder.totalAmount || activeOrder.amount || 0);
  const subtotal = Number(activeOrder.subtotal || totalAmount);
  const shippingAmount = Number(activeOrder.shippingAmount || 0);
  const discountAmount = Number(activeOrder.discountAmount || 0);

  const market = (activeOrder.market || address.country || "AE").toUpperCase();
  const vatRateLabel = market === "SA" ? "15.0% (KSA ZATCA)" : market === "BH" ? "10.0% (Bahrain NBR)" : market === "OM" ? "5.0% (Oman OTA)" : "5.0% (UAE FTA)";
  const vatAmount = activeOrder.taxAmount == null ? null : Number(activeOrder.taxAmount);
  const taxableSubtotal = vatAmount == null ? null : totalAmount - vatAmount;

  const handleCopyOrderNumber = () => {
    navigator.clipboard.writeText(orderNum);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const getAuthHeaders = (): Record<string, string> => {
    const token = getStoredAdminToken();
    return {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  const [revokingAccess, setRevokingAccess] = useState(false);

  const handleGetCustomerLink = async () => {
    if (!activeOrder?.id || customerLinkBusy) return;
    setCustomerLinkBusy(true);
    setCustomerLinkError("");
    try {
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(activeOrder.id)}/customer-link`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data?.token) {
        throw new Error(json.error?.message || "Could not create the secure order link");
      }
      const origin = new URL(window.location.href);
      if (origin.port === "5173") origin.port = "3000";
      const url = new URL(`/en/order-confirmation/${encodeURIComponent(json.data.orderNumber)}`, origin.origin);
      url.searchParams.set("access", json.data.token);
      setCustomerLink(url.toString());
    } catch (err: any) {
      setCustomerLinkError(err?.message || "Could not create the secure order link");
    } finally {
      setCustomerLinkBusy(false);
    }
  };

  const handleRevokeGuestAccess = async () => {
    if (!activeOrder?.id || revokingAccess) return;
    setRevokingAccess(true);
    setCustomerLinkError("");
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(activeOrder.id)}/revoke-access`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Could not revoke active guest order links");
      }
      setCustomerLink("");
      setActionSuccess(`All prior guest links & recovery cookies revoked (access epoch v${json.data?.guestAccessEpoch ?? "?"}).`);
      await refreshDetailedOrder();
    } catch (err: any) {
      setCustomerLinkError(err?.message || "Failed to revoke guest access");
    } finally {
      setRevokingAccess(false);
    }
  };

  const refreshDetailedOrder = async () => {
    if (!activeOrder?.id) return;
    const token = getStoredAdminToken();
    const res = await fetch(`/api/v1/admin/orders/${activeOrder.id}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => null);
    if (res && res.ok) {
      const json = await res.json();
      if (json.success && json.data) {
        setDetailedOrder(json.data);
      }
    }
  };

  const handleRecordCodCollection = async () => {
    if (codCollectBusy || !activeOrder?.id) return;
    setCodCollectBusy(true);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${activeOrder.id}/cod-collect`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          collectionReference: codCollectRef.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to record COD collection");
      }
      setActionSuccess(`COD payment collected (${json.data?.collectionReference || "Settled"}).`);
      setCodCollectRef("");
      await refreshDetailedOrder();
    } catch (err: any) {
      setRefundFeedback(`Refund error: ${err?.message || "COD collection failed"}`);
    } finally {
      setCodCollectBusy(false);
    }
  };

  const handleReviewCancellation = async (decision: "APPROVE" | "REJECT") => {
    if (lifecycleBusy || !activeOrder?.id) return;
    setLifecycleBusy(true);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${activeOrder.id}/cancellation-review`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          decision,
          reason: cancelReviewReason.trim() || (decision === "APPROVE" ? "Cancellation approved by admin" : "Cancellation request declined"),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to review cancellation request");
      }
      setActionSuccess(
        decision === "APPROVE"
          ? "Cancellation request approved and unshipped inventory restored."
          : "Cancellation request rejected; order remains active."
      );
      setCancelReviewReason("");
      await refreshDetailedOrder();
    } catch (err: any) {
      setRefundFeedback(`Refund error: ${err?.message || "Cancellation review failed"}`);
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleMarkOutForDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentName.trim() || !agentPhone.trim() || agentBusy) return;
    setAgentBusy(true);
    setAgentError(null);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${encodeURIComponent(activeOrder.id)}/out-for-delivery`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          agentName: agentName.trim(),
          agentPhone: agentPhone.trim(),
          vehicleInfo: agentVehicle.trim() || null,
          deliveryWindow: agentWindow.trim() || null,
          note: agentNote.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json?.error?.message || "Failed to update out for delivery details");
      }
      setActionSuccess(
        json.data?.notificationSent
          ? "Marked out for delivery and queued customer email with agent details."
          : "Out for delivery details already match the current agent (no duplicate email sent).",
      );
      await refreshDetailedOrder();
    } catch (err: any) {
      setAgentError(err?.message || "Failed to mark order out for delivery.");
    } finally {
      setAgentBusy(false);
    }
  };

  const handleRecordDeliveryAttempt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lifecycleBusy || !activeOrder?.id || !deliveryReason.trim()) return;
    setLifecycleBusy(true);
    setActionSuccess(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${activeOrder.id}/delivery-attempt`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          outcome: deliveryOutcome,
          reason: deliveryReason.trim(),
          rescheduledNote: rescheduledNote.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to record delivery attempt");
      }
      setActionSuccess(`Delivery attempt (${deliveryOutcome}) recorded.`);
      setDeliveryReason("");
      setRescheduledNote("");
      await refreshDetailedOrder();
    } catch (err: any) {
      setRefundFeedback(`Refund error: ${err?.message || "Delivery update failed"}`);
    } finally {
      setLifecycleBusy(false);
    }
  };

  const handleAddOrderNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (noteBusy || !activeOrder?.id || !noteInput.trim()) return;
    setNoteBusy(true);
    try {
      const res = await fetch(`/api/v1/admin/orders/${activeOrder.id}/notes`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          note: noteInput.trim(),
          isInternal: noteIsInternal,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to save note");
      }
      setNoteInput("");
      setActionSuccess(noteIsInternal ? "Internal staff note saved." : "Customer-visible update added to order timeline.");
      await refreshDetailedOrder();
    } catch (err: any) {
      setRefundFeedback(`Refund error: ${err?.message || "Note failed"}`);
    } finally {
      setNoteBusy(false);
    }
  };

  const handleExecuteRefund = async () => {
    if (isRefunding || !activeOrder?.id) return;
    setIsRefunding(true);
    setRefundFeedback(null);
    try {
      const res = await fetch(`/api/v1/admin/orders/${activeOrder.id}/refund`, {
        method: "POST",
        headers: getAuthHeaders(),
        body: JSON.stringify({
          action: refundAction,
          refundAmount: Number(refundAmountInput) || totalAmount,
          reason: refundReason,
          ...(manualConfirmationReference.trim()
            ? { manualConfirmationReference: manualConfirmationReference.trim() }
            : {}),
        }),
      });

      const json = await res.json();
      if (json.success) {
        const issuedAmount = Number(refundAmountInput || totalAmount);
        setRefundFeedback(
          refundAction === "STORE_CREDIT"
            ? `Store credit voucher ${json.data?.voucherCode || ""} issued for ${currency} ${issuedAmount.toLocaleString()}!`
            : json.data?.status === "REFUND_PENDING"
              ? `Refund initiated cleanly (PENDING settlement confirmation).`
              : `Refund recorded in ledger for ${currency} ${issuedAmount.toLocaleString()}.`
        );
        setManualConfirmationReference("");
        await refreshDetailedOrder();
        if (onOrderRefunded) {
          onOrderRefunded(activeOrder.id, json.data);
        }
      } else {
        throw new Error(json.error?.message || "Failed to process refund");
      }
    } catch (err: any) {
      setRefundFeedback(`Refund error: ${err?.message || "Internal failure"}`);
    } finally {
      setIsRefunding(false);
    }
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsUpdating(true);
    setActionSuccess(null);
    setStatusError(null);
    try {
      const updatedOrder = await onUpdateStatus(order.id, selectedStatus, trackingNumber, carrier, adminNote);
      setDetailedOrder(updatedOrder);
      setActionSuccess("Order workflow successfully updated.");
      setTimeout(() => setActionSuccess(null), 3500);
    } catch (err: any) {
      setStatusError(err instanceof Error ? err.message : "The order status could not be updated.");
      setSelectedStatus(activeOrder.status || "PENDING");
    } finally {
      setIsUpdating(false);
    }
  };

  const handlePrint = async () => {
    const receiptWindow = window.open("", "_blank");
    if (!receiptWindow) {
      setStatusError("Allow pop-ups to open the receipt.");
      return;
    }
    receiptWindow.opener = null;
    try {
      const token = getStoredAdminToken();
      if (!token) throw new Error("Sign in again to view the receipt.");
      const response = await fetch(`/api/v1/orders/${encodeURIComponent(orderNum)}/receipt?locale=en&format=html`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("The receipt could not be loaded.");
      receiptWindow.document.open();
      receiptWindow.document.write(await response.text());
      receiptWindow.document.close();
    } catch (error) {
      receiptWindow.close();
      setStatusError(error instanceof Error ? error.message : "The receipt could not be loaded.");
    }
  };

  const currentStepIdx = ORDER_STEPS.findIndex((s) => s.key === activeOrder.status);

  if (!isOpen || !order) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-none shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="p-5 sm:p-6 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-4 bg-neutral-50/50 dark:bg-neutral-900/50">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="font-mono text-base sm:text-lg font-bold text-neutral-900 dark:text-white">
                {orderNum}
              </span>
              <button
                type="button"
                onClick={handleCopyOrderNumber}
                title="Copy Order Reference"
                className="p-1 rounded text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200 dark:hover:bg-neutral-800 transition-colors"
              >
                {copiedId ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
              <span
                className={`px-2.5 py-0.5 text-xs font-mono font-semibold uppercase tracking-wider rounded-none ${order.status === "DELIVERED"
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                  : order.status === "SHIPPED"
                    ? "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30"
                    : order.status === "FULFILLING"
                      ? "bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30"
                      : order.status === "PAID"
                        ? "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30"
                        : order.status === "CANCELLED"
                          ? "bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                  }`}
              >
                {order.status}
              </span>
              <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">
                Market: <strong className="text-neutral-900 dark:text-white">{order.market || order.shippingAddress?.country || "AE"}</strong>
              </span>
            </div>
            <p className="text-xs text-neutral-600 dark:text-neutral-400 font-sans">
              Order placed on {order.createdAt ? new Date(order.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : order.date || "Today"}
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleGetCustomerLink()}
              disabled={customerLinkBusy}
              title="Create an expiring, audited support link for the customer order view"
              className="p-2 text-xs border border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-white text-neutral-700 dark:text-neutral-300 rounded transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <ExternalLink size={14} />
              <span className="hidden sm:inline">Customer Link</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRevokeGuestAccess()}
              disabled={revokingAccess}
              data-testid="admin-revoke-access-btn"
              title="Invalidate all prior emailed links and guest recovery cookies for this order"
              className="p-2 text-xs border border-rose-200 dark:border-rose-900 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-300 rounded transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              <ShieldCheck size={14} />
              <span className="hidden sm:inline">{revokingAccess ? "Revoking..." : "Revoke Access"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePrint()}
              title="View and print the itemized order receipt"
              className="p-2 text-xs border border-neutral-200 dark:border-neutral-800 hover:border-neutral-900 dark:hover:border-white text-neutral-700 dark:text-neutral-300 rounded transition-colors flex items-center gap-1.5"
            >
              <Printer size={14} />
              <span className="hidden sm:inline">View & Print Receipt</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              title="Close modal"
              className="p-2 text-neutral-400 hover:text-neutral-900 dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {(customerLink || customerLinkError) && (
          <div className="px-5 sm:px-6 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900 space-y-2">
            {customerLinkError && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{customerLinkError}</p>}
            {customerLink && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input aria-label="Secure customer order link" readOnly value={customerLink} onFocus={(event) => event.currentTarget.select()} className="min-w-0 flex-1 px-3 py-2 text-xs border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white" />
                <a href={customerLink} target="_blank" rel="noopener noreferrer" className="px-3 py-2 text-xs bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 text-center">Open Customer View</a>
              </div>
            )}
          </div>
        )}

        {/* Modal Scrollable Body */}
        <div className="overflow-y-auto p-5 sm:p-6 space-y-6 flex-1 text-xs font-sans">
          {actionSuccess && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 flex items-center gap-2 rounded-none">
              <Check size={14} />
              <span>{actionSuccess}</span>
            </div>
          )}
          {statusError && (
            <div role="alert" className="p-3 border border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-400">
              {statusError}
            </div>
          )}

          {/* 1. Lifecycle Progression Tracker */}
          {order.status !== "CANCELLED" ? (
            <div className="p-4 bg-neutral-50 dark:bg-neutral-900/40 border border-neutral-200 dark:border-neutral-800">
              <h4 className="text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-300 font-semibold mb-3">
                Order Fulfillment Pipeline
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {ORDER_STEPS.map((step, idx) => {
                  const isDone = currentStepIdx >= idx;
                  const isCurrent = order.status === step.key;

                  return (
                    <div
                      key={step.key}
                      onClick={() => setSelectedStatus(step.key)}
                      className={`p-2.5 border rounded-none cursor-pointer transition-all ${isCurrent
                        ? "border-black dark:border-white bg-black/5 dark:bg-white/10 font-medium"
                        : isDone
                          ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                          : "border-neutral-200 dark:border-neutral-800 opacity-60 hover:opacity-100"
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold">{step.label}</span>
                        {isDone ? (
                          <Check size={12} className="text-emerald-500" />
                        ) : (
                          <span className="text-xs text-neutral-500">#{idx + 1}</span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1">{step.desc}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 flex items-center gap-3">
              <AlertCircle size={18} />
              <div>
                <p className="font-semibold text-xs">This order has been cancelled</p>
                <p className="text-xs opacity-90">Inventory reservations have been released back to stock.</p>
              </div>
            </div>
          )}

          {/* Linked Return Requests */}
          {Array.isArray(activeOrder.returnRequests) && activeOrder.returnRequests.length > 0 && (
            <div className="p-4 border border-amber-500/40 bg-amber-500/5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs uppercase tracking-wider text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1.5">
                  <RotateCcw size={13} />
                  Linked RMA Return Request ({activeOrder.returnRequests.length})
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-semibold border border-amber-500/30">
                  {activeOrder.returnRequests[0].status}
                </span>
              </div>

              {activeOrder.returnRequests.map((ret: any) => (
                <div key={ret.id} className="p-3 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold text-neutral-900 dark:text-white">
                        {ret.returnNumber}
                      </span>
                      <span className="text-xs text-neutral-600 dark:text-neutral-400 ml-2">
                        Resolution: <strong className="text-neutral-800 dark:text-neutral-200">{ret.requestedAction}</strong>
                      </span>
                    </div>
                    <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">
                      Reverse Tracking: <strong className="text-amber-700 dark:text-amber-400">{ret.trackingNumber || `DXB-RET-${ret.returnNumber?.slice(-6) || "882104"}`}</strong>
                    </span>
                  </div>

                  <p className="text-xs text-neutral-700 dark:text-neutral-300">
                    <strong>Customer Reason:</strong> {ret.reason}
                  </p>

                  {/* Return items */}
                  {Array.isArray(ret.items) && ret.items.length > 0 && (
                    <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1">
                      <span className="text-xs uppercase font-mono text-neutral-500 font-medium">Items for inspection:</span>
                      {ret.items.map((it: any) => (
                        <div key={it.id} className="flex items-center justify-between text-xs">
                          <span>{it.productNameEn || it.orderItem?.productNameEn || "Fragrance"} (Qty: {it.quantity})</span>
                          <span className="font-mono text-purple-600 dark:text-purple-400 font-medium">
                            {it.condition || it.inspection?.condition || "PENDING"} → {it.disposition || it.inspection?.disposition || "PENDING"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 2. Main Grid: Client Dossier & Shipment Tracking */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Client & Delivery Card */}
            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <span className="font-mono text-xs uppercase tracking-wider text-neutral-600 dark:text-neutral-400 font-semibold flex items-center gap-1.5">
                  <User size={13} className="text-accent" />
                  Client & Shipping Details
                </span>
                {clientPhone && (
                  <a
                    href={`https://wa.me/${clientPhone.replace(/[^0-9]/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-[#128C7E] flex items-center gap-1 hover:underline"
                  >
                    <MessageSquare size={12} />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-sm font-semibold text-neutral-900 dark:text-white">
                  {clientName}
                </p>
                {clientEmail && (
                  <p className="text-xs text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Mail size={12} className="text-neutral-500" />
                    <a href={`mailto:${clientEmail}`} className="hover:underline">{clientEmail}</a>
                  </p>
                )}
                {clientPhone && (
                  <p className="text-xs text-neutral-700 dark:text-neutral-300 flex items-center gap-1.5">
                    <Phone size={12} className="text-neutral-500" />
                    <a href={`tel:${clientPhone}`} className="hover:underline">{clientPhone}</a>
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-neutral-200/60 dark:border-neutral-800/60 space-y-1">
                <span className="text-xs font-mono uppercase text-neutral-600 dark:text-neutral-400 font-medium flex items-center gap-1">
                  <MapPin size={11} /> Destination
                </span>
                <p className="text-xs text-neutral-800 dark:text-neutral-200 leading-relaxed font-sans">
                  {address.addressLine1 || "Al Wasl Road, Villa 42"}, {address.city || "Dubai"}, {address.stateOrEmirate || "Dubai"}, {address.country || "AE"}
                </p>
              </div>
            </div>

            {/* Shipment & Courier Card */}
            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-neutral-200 dark:border-neutral-800">
                <span className="font-mono text-xs uppercase tracking-wider text-neutral-600 dark:text-neutral-400 font-semibold flex items-center gap-1.5">
                  <Truck size={13} className="text-accent" />
                  Courier & Climate Tracking
                </span>
                <span className="text-xs font-mono font-medium text-emerald-600 dark:text-emerald-400">
                  White-Glove UAE
                </span>
              </div>

              <div className="space-y-2">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                    Carrier Partner
                  </label>
                  <select
                    value={carrier}
                    onChange={(e) => setCarrier(e.target.value)}
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded focus:outline-none font-sans"
                  >
                    <option value="DHL_EXPRESS">DHL Express (UAE Courier)</option>
                    <option value="ARAMEX">Aramex Climate Courier</option>
                    <option value="FEDEX">FedEx International Priority</option>
                    <option value="LOCAL_COURIER">Muschio VIP White-Glove Fleet (DXB/AUH)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                    Tracking Number
                  </label>
                  <input
                    type="text"
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                    placeholder="e.g. DXB-VIP-981245 or DHL 7819203"
                    className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded font-mono focus:outline-none"
                  />
                </div>
              </div>

              {shipment?.trackingUrl && (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-accent hover:underline pt-1"
                >
                  <ExternalLink size={12} />
                  <span>Open Live Carrier Tracking Sheet</span>
                </a>
              )}
            </div>
          </div>

          {/* 3. Line Items Table */}
          <div className="border border-neutral-200 dark:border-neutral-800 overflow-hidden">
            <div className="p-3 bg-neutral-100 dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-white flex items-center gap-2">
                <Package size={14} className="text-accent" />
                Ordered Fragrances & Items ({items.length || 1})
              </span>
            </div>

            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-start text-xs font-sans min-w-[560px]">
                <thead className="bg-neutral-50 dark:bg-neutral-900/50 text-neutral-700 dark:text-neutral-300 uppercase text-xs font-semibold tracking-wider border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="p-3 text-start">Fragrance</th>
                    <th className="p-3 text-start">Size / Volume</th>
                    <th className="p-3 text-start">SKU</th>
                    <th className="p-3 text-end">Unit Price</th>
                    <th className="p-3 text-center">Qty</th>
                    <th className="p-3 text-end">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {items.length > 0 ? (
                    items.map((item: any, idx: number) => {
                      const itemUnitPrice = Number(item.unitPrice || item.price || (totalAmount / (items.length || 1)));
                      const itemQty = Number(item.quantity || 1);
                      const itemTotal = Number(item.totalPrice || (itemUnitPrice * itemQty));

                      return (
                        <tr key={item.id || idx} className="hover:bg-neutral-50/50 dark:hover:bg-neutral-900/50">
                          <td className="p-3">
                            <p className="font-semibold text-neutral-900 dark:text-white">
                              {item.productNameEn || item.nameEn || item.name || "Luxury Fragrance"}
                            </p>
                            {item.productNameAr && (
                              <p className="text-xs text-neutral-500 dark:text-neutral-400 font-sans" dir="rtl">
                                {item.productNameAr}
                              </p>
                            )}
                          </td>
                          <td className="p-3 font-mono text-neutral-700 dark:text-neutral-300">
                            {item.sizeLabel || "100ml Bottle"}
                          </td>
                          <td className="p-3 font-mono text-neutral-600 dark:text-neutral-400 text-xs">
                            {item.sku || "FRAG-VOL"}
                          </td>
                          <td className="p-3 text-end font-mono">
                            {itemUnitPrice.toLocaleString()} {currency}
                          </td>
                          <td className="p-3 text-center font-mono font-medium">
                            {itemQty}
                          </td>
                          <td className="p-3 text-end font-mono font-semibold text-neutral-900 dark:text-white">
                            {itemTotal.toLocaleString()} {currency}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td className="p-3">
                        <p className="font-semibold text-neutral-900 dark:text-white">
                          {order.title || "Amouage Interlude 53 Man Extrait"}
                        </p>
                      </td>
                      <td className="p-3 font-mono text-neutral-700 dark:text-neutral-300">100ml Bottle</td>
                      <td className="p-3 font-mono text-neutral-600 dark:text-neutral-400">AMO-INT53-100</td>
                      <td className="p-3 text-end font-mono">{totalAmount.toLocaleString()} {currency}</td>
                      <td className="p-3 text-center font-mono">1</td>
                      <td className="p-3 text-end font-mono font-semibold text-neutral-900 dark:text-white">
                        {totalAmount.toLocaleString()} {currency}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 4. Financial Summary & Payment Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Payment Method / Verification */}
            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 space-y-2.5">
              <div className="flex items-center justify-between pb-1 border-b border-neutral-200 dark:border-neutral-800">
                <span className="font-mono text-xs uppercase tracking-wider text-neutral-600 dark:text-neutral-400 font-semibold flex items-center gap-1.5">
                  <CreditCard size={13} className="text-accent" />
                  Payment Clearance & Verification
                </span>
                <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400 font-semibold uppercase">
                  {primaryPayment?.status || (order.status === "PAID" || order.status === "SHIPPED" || order.status === "DELIVERED" ? "CAPTURED" : "PENDING")}
                </span>
              </div>

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-neutral-600 dark:text-neutral-400">Method / Gateway:</span>
                  <span className="font-mono font-semibold text-neutral-900 dark:text-white uppercase flex items-center gap-1.5">
                    {primaryPayment?.provider === "CASH_ON_DELIVERY"
                      ? "Cash on Delivery (COD)"
                      : primaryPayment?.provider === "TABBY"
                        ? "Tabby (4 Installments)"
                        : primaryPayment?.provider === "TAMARA"
                          ? "Tamara (4 Installments)"
                          : primaryPayment?.provider === "APPLE_PAY"
                            ? "Apple Pay"
                            : primaryPayment?.provider === "GOOGLE_PAY"
                              ? "Google Pay"
                              : "Credit / Debit Card (Stripe)"}
                  </span>
                </div>

                {/* Tabby / Tamara Installment Schedule */}
                {(primaryPayment?.provider === "TABBY" || primaryPayment?.provider === "TAMARA") && (
                  <div className="py-1 px-2 rounded bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/60 text-xs flex items-center justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">Installments:</span>
                    <span className="font-mono text-neutral-900 dark:text-white font-semibold">
                      4 × {currency} {(totalAmount / 4).toFixed(2)} (0% Interest)
                    </span>
                  </div>
                )}

                {/* Cash on Delivery Delivery Note & Settlement */}
                {primaryPayment?.provider === "CASH_ON_DELIVERY" && (
                  <div className="p-2.5 rounded bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/60 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-neutral-600 dark:text-neutral-400">COD Collection:</span>
                      <span
                        className={`font-medium ${
                          primaryPayment.status === "CAPTURED"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-700 dark:text-amber-400"
                        }`}
                      >
                        {primaryPayment.status === "CAPTURED"
                          ? `Collected (${primaryPayment.gatewayReference || "Settled"})`
                          : `Collect ${currency} ${totalAmount.toLocaleString()} upon client handover`}
                      </span>
                    </div>
                    {primaryPayment.status !== "CAPTURED" &&
                      !["CANCELLED", "REFUNDED"].includes(activeOrder.status) && (
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            data-testid="admin-cod-collect-ref"
                            value={codCollectRef}
                            onChange={(e) => setCodCollectRef(e.target.value)}
                            placeholder="Courier POS / Cash Receipt Ref (optional)"
                            className="flex-1 px-2 py-1 text-xs bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 rounded font-mono"
                          />
                          <button
                            type="button"
                            data-testid="admin-cod-collect-btn"
                            disabled={codCollectBusy}
                            onClick={handleRecordCodCollection}
                            className="px-2.5 py-1 bg-black text-white dark:bg-white dark:text-black rounded text-[11px] font-semibold disabled:opacity-50"
                          >
                            {codCollectBusy ? "Saving..." : "Record COD Collection"}
                          </button>
                        </div>
                      )}
                  </div>
                )}

                {/* Card Brand & Last4 Dossier */}
                {(cardBrand || cardLast4) && (
                  <div className="flex items-center justify-between py-1 px-2 rounded bg-neutral-100 dark:bg-neutral-800/60 border border-neutral-200 dark:border-neutral-700/60 text-xs">
                    <span className="text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                      <CreditCard size={13} />
                      <span>Card Details:</span>
                    </span>
                    <div className="flex items-center gap-1.5 font-mono font-semibold">
                      {cardBrand && (
                        <span className={`text-xs px-1.5 py-0.5 rounded text-white font-bold ${cardBrand === "VISA" ? "bg-blue-600" : cardBrand === "MASTERCARD" ? "bg-red-600" : cardBrand === "AMEX" ? "bg-emerald-600" : "bg-neutral-700"
                          }`}>
                          {cardBrand}
                        </span>
                      )}
                      {cardLast4 && <span className="text-neutral-900 dark:text-white">•••• {cardLast4}</span>}
                    </div>
                  </div>
                )}

                {cardHolder && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">Cardholder:</span>
                    <span className="font-medium text-neutral-900 dark:text-white truncate max-w-[180px]">
                      {cardHolder}
                    </span>
                  </div>
                )}

                {transactionId && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">Transaction ID:</span>
                    <span className="font-mono text-xs text-neutral-700 dark:text-neutral-300 truncate max-w-[180px]" title={transactionId}>
                      {transactionId}
                    </span>
                  </div>
                )}

                {paymentDate && (
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-600 dark:text-neutral-400">Settled At:</span>
                    <span className="font-mono text-xs text-neutral-600 dark:text-neutral-400">
                      {new Date(paymentDate).toLocaleString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                )}

                {receiptUrl && (
                  <div className="pt-1 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
                    <a
                      href={receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-accent hover:underline flex items-center gap-1 font-mono"
                    >
                      <span>View Official Stripe Receipt</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Calculations Breakdown */}
            <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 space-y-2">
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400 text-xs">
                <span>Gross Items Subtotal:</span>
                <span className="font-mono font-medium text-neutral-900 dark:text-white">
                  {subtotal.toLocaleString()} {currency}
                </span>
              </div>
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400 text-xs">
                <span>Climate Courier Delivery:</span>
                <span className="font-mono font-medium text-neutral-900 dark:text-white">
                  {shippingAmount > 0 ? `${shippingAmount.toLocaleString()} ${currency}` : "Complimentary"}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-600 text-xs">
                  <span>Loyalty Credit Redeemed:</span>
                  <span className="font-mono font-medium">-{discountAmount.toLocaleString()} {currency}</span>
                </div>
              )}

              {/* VAT & Tax Invoice Breakdown */}
              <div className="pt-2 border-t border-dashed border-neutral-200 dark:border-neutral-800 space-y-1">
                <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400 text-xs">
                  <span>Taxable Base (Ex-VAT):</span>
                  <span className="font-mono text-neutral-800 dark:text-neutral-200">
                    {taxableSubtotal == null ? "—" : `${taxableSubtotal.toFixed(2)} ${currency}`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400 text-xs">
                  <span>VAT Rate:</span>
                  <span className="font-mono text-neutral-800 dark:text-neutral-200">{vatRateLabel}</span>
                </div>
                <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400 text-xs">
                  <span>VAT Amount (Included):</span>
                  <span className="font-mono font-medium text-neutral-900 dark:text-white">
                    {vatAmount == null ? "—" : `${vatAmount.toFixed(2)} ${currency}`}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-sm font-semibold">
                <div>
                  <span className="text-neutral-900 dark:text-white block">Net Total Settled:</span>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400 font-normal">VAT Inclusive</span>
                </div>
                <span className="font-mono text-base font-bold text-neutral-900 dark:text-white">
                  {totalAmount.toLocaleString()} {currency}
                </span>
              </div>
            </div>
          </div>

          {/* 4a. Pending Customer Cancellation Request Review */}
          {(() => {
            const evs = Array.isArray(activeOrder.events) ? activeOrder.events : [];
            const lastReq = [...evs].reverse().find((e: any) => e.eventName === "CANCELLATION_REQUESTED");
            const lastDecision = [...evs].reverse().find(
              (e: any) => e.eventName === "CANCELLATION_APPROVED" || e.eventName === "CANCELLATION_REJECTED"
            );
            const isPendingCancel =
              lastReq &&
              activeOrder.status !== "CANCELLED" &&
              (!lastDecision || new Date(lastDecision.createdAt).getTime() < new Date(lastReq.createdAt).getTime());

            if (!isPendingCancel) return null;
            return (
              <div
                data-testid="admin-pending-cancel-review"
                className="p-4 border border-amber-500/50 bg-amber-50/70 dark:bg-amber-950/20 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                    <AlertCircle size={14} />
                    Customer Cancellation Request Pending Review
                  </span>
                  <span className="text-[11px] font-mono text-amber-700 dark:text-amber-400">
                    {new Date(lastReq.createdAt).toLocaleString("en-GB")}
                  </span>
                </div>
                <p className="text-xs text-neutral-800 dark:text-neutral-200">
                  <strong>Reason:</strong> {lastReq.payload?.reason || "Requested by customer"}
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={cancelReviewReason}
                    onChange={(e) => setCancelReviewReason(e.target.value)}
                    placeholder="Decision reason (required audit note)..."
                    className="flex-1 px-3 py-1.5 text-xs border border-neutral-300 dark:border-neutral-700 rounded bg-white dark:bg-neutral-900"
                  />
                  <button
                    type="button"
                    disabled={lifecycleBusy}
                    onClick={() => handleReviewCancellation("APPROVE")}
                    data-testid="approve-cancel-request-btn"
                    className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium rounded disabled:opacity-50"
                  >
                    Approve Cancel &amp; Restock
                  </button>
                  <button
                    type="button"
                    disabled={lifecycleBusy}
                    onClick={() => handleReviewCancellation("REJECT")}
                    data-testid="reject-cancel-request-btn"
                    className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium rounded disabled:opacity-50"
                  >
                    Decline Request
                  </button>
                </div>
              </div>
            );
          })()}

          {/* 4a-bis. Billing Documents (Invoices, Receipts & Credit Notes) */}
          <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-900/30 space-y-3" data-testid="admin-billing-documents-panel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                <Printer size={14} />
                Billing Documents (PDF)
              </h4>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={billingBusy}
                  onClick={() => void handleIssueBillingDoc("ORDER_INVOICE")}
                  className="px-2.5 py-1 text-[11px] font-medium border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-neutral-900 dark:hover:border-white disabled:opacity-50"
                >
                  Issue Invoice
                </button>
                <button
                  type="button"
                  disabled={billingBusy || !payments.some((p: any) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED")}
                  title={!payments.some((p: any) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED") ? "Payment must be captured before issuing a receipt" : "Issue paid receipt"}
                  onClick={() => void handleIssueBillingDoc("PAYMENT_RECEIPT")}
                  className="px-2.5 py-1 text-[11px] font-medium border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:border-neutral-900 dark:hover:border-white disabled:opacity-50"
                >
                  Issue Paid Receipt
                </button>
              </div>
            </div>

            {billingCompliance && !billingCompliance.isTaxInvoiceReady && (
              <div className="p-2.5 border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 text-[11px]">
                <strong>Compliance notice:</strong> Merchant 15-digit UAE VAT TRN is not configured. Invoices are issued as non-tax commercial documents until a verified TRN is configured in Settings → Policies.
              </div>
            )}

            {billingFeedback && (
              <p className="text-[11px] text-neutral-700 dark:text-neutral-300 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 px-2.5 py-1.5">
                {billingFeedback}
              </p>
            )}

            {billingLoading ? (
              <p className="text-[11px] text-neutral-500">Loading billing documents…</p>
            ) : billingDocs.length === 0 ? (
              <p className="text-[11px] text-neutral-500">
                No PDF billing documents issued yet for this order.
                {!payments.some((p: any) => p.status === "CAPTURED" || p.status === "PARTIALLY_REFUNDED" || p.status === "REFUNDED")
                  ? " Payment receipt is unavailable until payment is confirmed captured."
                  : ""}
              </p>
            ) : (
              <div className="space-y-2">
                {billingDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="p-2.5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-neutral-900 dark:text-white">
                          {doc.documentNumber}
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300">
                          {String(doc.documentType).replace(/_/g, " ")}
                        </span>
                        <span className={`px-1.5 py-0.5 text-[10px] font-mono uppercase ${doc.status === "ISSUED" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}>
                          {doc.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-500">
                        Issued {new Date(doc.issuedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })} · Payment: {doc.paymentStatus} · {Number(doc.totalAmount).toFixed(2)} {doc.currency}
                        {doc.originalDocumentNumber ? ` · Ref: ${doc.originalDocumentNumber}` : ""}
                      </p>
                      {doc.blockerMessage && (
                        <p className="text-[10px] text-amber-700 dark:text-amber-400">{doc.blockerMessage}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {doc.status === "ISSUED" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleOpenBillingPdf(doc, false)}
                            className="px-2.5 py-1 text-[11px] border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white"
                          >
                            Preview PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleOpenBillingPdf(doc, true)}
                            className="px-2.5 py-1 text-[11px] bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                          >
                            Download PDF
                          </button>
                          <button
                            type="button"
                            disabled={billingBusy}
                            onClick={() => void handleResendDocumentEmail(doc)}
                            className="px-2.5 py-1 text-[11px] border border-neutral-300 dark:border-neutral-700 hover:border-neutral-900 dark:hover:border-white disabled:opacity-50"
                          >
                            Email PDF
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 4b. Order Refund & Store Credit Issuance Panel */}
          {(() => {
            const paidAmount = payments.reduce(
              (acc: number, p: any) =>
                ["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(String(p.status || ""))
                  ? acc + Number(p.amount || 0)
                  : acc,
              0
            );
            const alreadyRefunded = payments.reduce((acc: number, p: any) => {
              if (p.refundedAmount != null) return acc + Number(p.refundedAmount || 0);
              const evTotal = (Array.isArray(p.events) ? p.events : [])
                .filter((ev: any) => ["REFUND_SUCCEEDED", "MANUAL_REFUND_CONFIRMED"].includes(String(ev.eventType || "")))
                .reduce((s: number, ev: any) => s + Number(ev.payload?.amount || 0), 0);
              return acc + evTotal;
            }, 0);
            const remainingRefundable = Math.max(0, Number((paidAmount - alreadyRefunded).toFixed(2)));
            const isManualProvider =
              !primaryPayment || primaryPayment.provider === "COD" || primaryPayment.provider === "BANK_TRANSFER" || primaryPayment.provider === "CASH";
            const paymentEvents = payments.flatMap((p: any) =>
              Array.isArray(p.events) ? p.events : []
            );
            const refundHistory = paymentEvents.filter((ev: any) =>
              String(ev.eventType || "").includes("REFUND") || String(ev.eventType || "").includes("STORE_CREDIT")
            );
            const showPanel = activeOrder.status !== "CANCELLED" || paidAmount > 0;
            if (!showPanel) return null;

            return (
              <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-white flex items-center gap-1.5">
                      <CreditCard size={14} className="text-neutral-700 dark:text-neutral-300" />
                      Financial Refund & Store Credit Issuance
                    </span>
                    <p className="text-[11px] font-mono text-neutral-500 mt-0.5">
                      Paid: {paidAmount.toFixed(2)} {currency} • Refunded: {alreadyRefunded.toFixed(2)} {currency} • Remaining Refundable: <strong>{remainingRefundable.toFixed(2)} {currency}</strong>
                    </p>
                  </div>
                  {activeOrder.status === "REFUNDED" && remainingRefundable <= 0 ? (
                    <span className="px-2.5 py-0.5 text-xs font-mono font-bold uppercase rounded bg-rose-500/10 text-rose-600 border border-rose-500/30">
                      Fully Refunded
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowRefundSection(!showRefundSection)}
                      data-testid="toggle-refund-controls-btn"
                      className="text-xs font-semibold text-accent hover:underline flex items-center gap-1"
                    >
                      {showRefundSection ? "Hide Refund Controls" : "Open Refund Controls"}
                    </button>
                  )}
                </div>

                {refundFeedback && (
                  <div className={`p-3 text-xs border rounded ${refundFeedback.startsWith("Refund error")
                    ? "bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                    }`}>
                    {refundFeedback}
                  </div>
                )}

                {refundHistory.length > 0 && (
                  <div className="space-y-1.5 border-t border-neutral-200 dark:border-neutral-800 pt-2">
                    <span className="text-[11px] font-mono uppercase text-neutral-500 block">
                      Refund &amp; Credit History
                    </span>
                    {refundHistory.map((ev: any) => (
                      <div
                        key={ev.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono bg-white dark:bg-neutral-950 p-2 border border-neutral-200 dark:border-neutral-800 rounded"
                      >
                        <span>
                          <strong>{ev.eventType}</strong>
                          {ev.payload?.amount ? ` • ${Number(ev.payload.amount).toFixed(2)} ${currency}` : ""}
                          {ev.payload?.confirmationReference ? ` • Ref: ${ev.payload.confirmationReference}` : ""}
                          {ev.payload?.voucherCode ? ` • Code: ${ev.payload.voucherCode}` : ""}
                          {ev.payload?.failureReason ? ` • Error: ${ev.payload.failureReason}` : ""}
                        </span>
                        <span className="text-neutral-500">
                          {ev.createdAt ? new Date(ev.createdAt).toLocaleString("en-GB") : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {showRefundSection && (
                  <div className="p-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-3 pt-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                          Refund Resolution Method
                        </label>
                        <select
                          value={refundAction}
                          onChange={(e) => setRefundAction(e.target.value as any)}
                          className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-2 rounded focus:outline-none font-medium"
                        >
                          <option value="REFUND">Refund Original Payment (Stripe / Manual COD)</option>
                          <option value="STORE_CREDIT">Issue Store Credit Voucher (12M Validity)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                          Refund Amount ({currency})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={refundAmountInput}
                          onChange={(e) => setRefundAmountInput(e.target.value)}
                          className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-2 rounded focus:outline-none font-mono"
                        />
                      </div>
                    </div>

                    {refundAction === "REFUND" && (
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                          {isManualProvider
                            ? "Manual Payout Confirmation Reference (Required for COD / Bank Transfer)"
                            : "Gateway Refund Reference Override (Optional)"}
                        </label>
                        <input
                          type="text"
                          value={manualConfirmationReference}
                          onChange={(e) => setManualConfirmationReference(e.target.value)}
                          placeholder="e.g. BANK-REF-2026-8812 or COD-CASH-RECEIPT-42"
                          className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-2 rounded focus:outline-none font-mono"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                        Administrative Refund Reason & Audit Note
                      </label>
                      <input
                        type="text"
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="e.g. 7-Day Guarantee Sealed Return / Client Service Concession"
                        className="w-full bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-2 rounded focus:outline-none"
                      />
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={isRefunding}
                        onClick={handleExecuteRefund}
                        data-testid="execute-order-refund-btn"
                        className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-medium text-xs rounded transition-colors disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                      >
                        <RotateCcw size={13} />
                        <span>{isRefunding ? "Processing Refund…" : refundAction === "STORE_CREDIT" ? "Issue Store Credit Voucher" : isManualProvider ? "Record Manual COD / Bank Refund" : "Process Gateway Refund"}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* 5. Update Status & Dispatch Form */}
          {(() => {
            const currentStatus = String(activeOrder.status || "PENDING").toUpperCase();
            const allowedTransitions: Record<string, string[]> = {
              PENDING: ["PAYMENT_PENDING", "AUTHORIZED", "PAID", "FULFILLING", "PAYMENT_FAILED", "CANCELLED"],
              PAYMENT_PENDING: ["AUTHORIZED", "PAID", "PAYMENT_FAILED", "CANCELLED"],
              AUTHORIZED: ["PAID", "CANCELLED", "PAYMENT_FAILED"],
              PAID: ["FULFILLING", "SHIPPED", "CANCELLED", "REFUNDED"],
              FULFILLING: ["SHIPPED", "CANCELLED", "REFUNDED"],
              PARTIALLY_SHIPPED: ["SHIPPED", "DELIVERED", "REFUNDED"],
              SHIPPED: ["DELIVERED", "REFUNDED"],
              DELIVERED: ["REFUNDED"],
              PAYMENT_FAILED: ["PENDING", "PAYMENT_PENDING", "CANCELLED"],
              CANCELLED: [],
              REFUNDED: [],
            };
            const statusOptions = [
              { value: "PENDING", label: "PENDING (Awaiting clearance)" },
              { value: "PAID", label: "PAID (Payment settled)" },
              { value: "FULFILLING", label: "FULFILLING (Packaging in cleanroom)" },
              { value: "SHIPPED", label: "SHIPPED (Handed to courier)" },
              { value: "DELIVERED", label: "DELIVERED (Client received)" },
              { value: "REFUNDED", label: "REFUNDED (Order refunded & closed)" },
              { value: "CANCELLED", label: "CANCELLED (Void & restock)" },
            ];
            const validTargets = allowedTransitions[currentStatus] || [];
            const isTerminal = validTargets.length === 0;

            return (
          <form onSubmit={handleStatusSubmit} className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-100/50 dark:bg-neutral-900/70 space-y-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-white block">
              Administrative Status Transition & Dispatch Controls
            </span>

            {isTerminal && (
              <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-3 py-2 rounded">
                This order is <strong>{currentStatus}</strong> (terminal state) and cannot transition to another fulfillment status.
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                  Target Workflow Status
                </label>
                <select
                  value={selectedStatus}
                  disabled={isTerminal}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-2 rounded focus:outline-none font-medium disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {statusOptions.map((opt) => {
                    const isAllowed = opt.value === currentStatus || validTargets.includes(opt.value);
                    return (
                      <option key={opt.value} value={opt.value} disabled={!isAllowed}>
                        {opt.label}{!isAllowed ? " — unavailable" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-neutral-600 dark:text-neutral-300 mb-1">
                  Internal Status Note (Logged to Timeline)
                </label>
                <input
                  type="text"
                  value={adminNote}
                  onChange={(e) => setAdminNote(e.target.value)}
                  placeholder="e.g. Dispatched via priority climate flight"
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-2 rounded focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onResendNotification(order.id, "whatsapp")}
                  className="px-3 py-1.5 rounded bg-[#128C7E]/10 hover:bg-[#128C7E]/20 text-[#128C7E] border border-[#128C7E]/30 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <MessageSquare size={13} />
                  <span>Resend WhatsApp Alert</span>
                </button>
                <button
                  type="button"
                  onClick={() => onResendNotification(order.id, "email")}
                  className="px-3 py-1.5 rounded bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <Mail size={13} />
                  <span>Resend Email Alert</span>
                </button>
              </div>

              <button
                type="submit"
                disabled={isUpdating || isTerminal || selectedStatus === currentStatus}
                className="px-5 py-2 bg-black hover:bg-neutral-800 text-white dark:bg-white dark:hover:bg-neutral-200 dark:text-black font-semibold text-xs tracking-wider uppercase transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isUpdating ? "Saving Transition…" : "Apply Status Update"}
              </button>
            </div>
          </form>
            );
          })()}

          {/* 5b. Out for Delivery — Delivery Agent Details & Customer Notification */}
          {(activeOrder.status === "SHIPPED" || activeOrder.status === "PARTIALLY_SHIPPED") && (
            <form onSubmit={handleMarkOutForDelivery} className="p-4 border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-blue-900 dark:text-blue-200 block">
                Out for Delivery — Assign Delivery Agent
              </span>
              <p className="text-[11px] text-blue-800/80 dark:text-blue-200/80">
                Save the courier’s details to mark this shipment out for delivery and email the customer. Reassigning a different agent sends an updated email; saving unchanged details will not send a duplicate.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={agentName}
                  onChange={(e) => setAgentName(e.target.value)}
                  placeholder="Delivery agent name *"
                  required
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                />
                <input
                  type="tel"
                  value={agentPhone}
                  onChange={(e) => setAgentPhone(e.target.value)}
                  placeholder="Agent phone (+971 50 ...) *"
                  required
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                />
                <input
                  type="text"
                  value={agentVehicle}
                  onChange={(e) => setAgentVehicle(e.target.value)}
                  placeholder="Vehicle / plate (optional)"
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                />
                <input
                  type="text"
                  value={agentWindow}
                  onChange={(e) => setAgentWindow(e.target.value)}
                  placeholder="Expected window (e.g. 2:00 PM – 5:00 PM)"
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                />
              </div>
              <input
                type="text"
                value={agentNote}
                onChange={(e) => setAgentNote(e.target.value)}
                placeholder="Optional note for customer (e.g. Call 10 minutes before arrival)"
                className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
              />
              {agentError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{agentError}</p>
              )}
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={agentBusy || !agentName.trim() || !agentPhone.trim()}
                  className="px-3.5 py-1.5 bg-blue-900 dark:bg-blue-100 text-white dark:text-blue-950 text-xs font-medium rounded hover:opacity-90 disabled:opacity-50"
                >
                  {agentBusy ? "Sending..." : "Mark Out for Delivery & Notify Customer"}
                </button>
              </div>
            </form>
          )}

          {/* 6. Delivery Attempt & Returned-to-Sender Outcome */}
          {(activeOrder.status === "SHIPPED" || activeOrder.status === "PARTIALLY_SHIPPED" || activeOrder.status === "FULFILLING") && (
            <form onSubmit={handleRecordDeliveryAttempt} className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/60 dark:bg-neutral-900/40 space-y-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-white block">
                Courier Delivery Attempt / Exception Log
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={deliveryOutcome}
                  onChange={(e) => setDeliveryOutcome(e.target.value as any)}
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                >
                  <option value="FAILED_ATTEMPT">Failed Delivery Attempt</option>
                  <option value="RESCHEDULED">Rescheduled Delivery Window</option>
                  <option value="RETURNED_TO_SENDER">Returned to Sender</option>
                </select>
                <input
                  type="text"
                  value={deliveryReason}
                  onChange={(e) => setDeliveryReason(e.target.value)}
                  placeholder="Reason (e.g. Recipient unavailable at villa)..."
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                />
                <input
                  type="text"
                  value={rescheduledNote}
                  onChange={(e) => setRescheduledNote(e.target.value)}
                  placeholder="Next window / courier note (optional)"
                  className="bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-2.5 py-1.5 rounded"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={lifecycleBusy || !deliveryReason.trim()}
                  className="px-3.5 py-1.5 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium rounded hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
                >
                  Record Delivery Attempt
                </button>
              </div>
            </form>
          )}

          {/* 7. Activity Timeline & Notes (Internal Staff Notes vs Customer-Visible Updates) */}
          <div className="p-4 border border-neutral-200 dark:border-neutral-800 bg-neutral-50/40 dark:bg-neutral-900/30 space-y-3">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-white block">
              Order Activity Timeline &amp; Notes
            </span>
            <form onSubmit={handleAddOrderNote} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNoteIsInternal(true)}
                  className={`px-2.5 py-1 text-[11px] rounded font-mono ${noteIsInternal ? "bg-amber-600 text-white" : "bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300"}`}
                >
                  Internal Staff Note (Hidden from Customer)
                </button>
                <button
                  type="button"
                  onClick={() => setNoteIsInternal(false)}
                  className={`px-2.5 py-1 text-[11px] rounded font-mono ${!noteIsInternal ? "bg-black text-white dark:bg-white dark:text-black" : "bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300"}`}
                >
                  Customer-Visible Update
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={noteIsInternal ? "Add private staff note..." : "Add timeline update visible on customer Order Track page..."}
                  className="flex-1 bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-xs px-3 py-1.5 rounded"
                />
                <button
                  type="submit"
                  disabled={noteBusy || !noteInput.trim()}
                  className="px-3.5 py-1.5 bg-neutral-900 text-white dark:bg-white dark:text-black text-xs font-medium rounded disabled:opacity-50"
                >
                  {noteBusy ? "Saving..." : "Add Note"}
                </button>
              </div>
            </form>

            {Array.isArray(activeOrder.events) && activeOrder.events.length > 0 && (
              <div className="max-h-48 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 border border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800 bg-white dark:bg-neutral-950 rounded">
                {activeOrder.events.map((ev: any) => (
                  <div key={ev.id} className="p-2.5 text-[11px] flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 font-mono">
                        <span className="font-semibold text-neutral-900 dark:text-white">{ev.eventName}</span>
                        {(ev.eventName === "ORDER_INTERNAL_NOTE" || ev.payload?.isInternal) && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 text-[10px] font-bold">
                            INTERNAL ONLY
                          </span>
                        )}
                      </div>
                      <p className="text-neutral-600 dark:text-neutral-400">
                        {ev.payload?.note || ev.payload?.reason || (ev.payload?.to ? `Status -> ${ev.payload.to}` : "")}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-500">
                      {ev.createdAt ? new Date(ev.createdAt).toLocaleString("en-GB") : ""}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
