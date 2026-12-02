import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  RefreshCw,
  CheckCircle2,
  RotateCcw,
  Lock,
  ExternalLink,
  Search,
  UserCheck,
  Radio,
} from "lucide-react";

interface SupportStaffMember {
  id: string;
  name: string;
  role: string;
}

interface SupportConversationSummary {
  id: string;
  conversationCode: string;
  subject: string | null;
  status: "OPEN" | "RESOLVED";
  orderId: string | null;
  orderNumber: string | null;
  returnRequestId: string | null;
  customer: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    phone: string | null;
  } | null;
  guestName: string | null;
  guestEmail: string | null;
  assignedAdminId: string | null;
  assignedAdminName: string | null;
  unreadForAdmin: number;
  unreadForCustomer: number;
  lastMessageAt: string;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number;
    currency: string;
  } | null;
  lastMessage: {
    senderType: "CUSTOMER" | "ADMIN" | "SYSTEM";
    senderName: string | null;
    body: string;
    isInternal: boolean;
    createdAt: string;
  } | null;
}

interface SupportMessageItem {
  id: string;
  senderType: "CUSTOMER" | "ADMIN" | "SYSTEM";
  senderId: string | null;
  senderName: string | null;
  body: string;
  isInternal: boolean;
  createdAt: string;
}

interface SupportConversationDetail {
  id: string;
  conversationCode: string;
  subject: string | null;
  status: "OPEN" | "RESOLVED";
  orderId: string | null;
  orderNumber: string | null;
  returnRequestId: string | null;
  customer: {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    phone: string | null;
  } | null;
  guestName: string | null;
  guestEmail: string | null;
  assignedAdminId: string | null;
  assignedAdminName: string | null;
  unreadForAdmin: number;
  unreadForCustomer: number;
  lastMessageAt: string;
  resolvedAt: string | null;
  createdAt: string;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    totalAmount: number | string;
    currency: string;
    payments?: Array<{
      id: string;
      provider: string;
      status: string;
      amount: number | string;
      refundedAmount?: number | string | null;
    }>;
    returnRequests?: Array<{
      id: string;
      returnNumber: string;
      status: string;
      refundAmount?: number | string | null;
    }>;
  } | null;
  messages: SupportMessageItem[];
  staffList: SupportStaffMember[];
}

interface SupportInboxTabProps {
  token: string;
  onOpenOrder: (orderNumber: string) => void;
  onUnreadCountChange?: (count: number) => void;
  onToast?: (type: "enquiry" | "system", title: string, message: string) => void;
}

export function SupportInboxTab({
  token,
  onOpenOrder,
  onUnreadCountChange,
  onToast,
}: SupportInboxTabProps) {
  const [availabilityOnline, setAvailabilityOnline] = useState<boolean>(false);
  const [availabilityLoading, setAvailabilityLoading] = useState<boolean>(true);
  const [availabilitySaving, setAvailabilitySaving] = useState<boolean>(false);

  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "RESOLVED">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [conversations, setConversations] = useState<SupportConversationSummary[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeConversation, setActiveConversation] = useState<SupportConversationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);

  const [orderLinkDraft, setOrderLinkDraft] = useState("");
  const [updatingMeta, setUpdatingMeta] = useState(false);

  const threadEndRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef<string | null>(null);
  const detailReqSeqRef = useRef(0);
  selectedIdRef.current = selectedId;

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const fetchAvailability = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/admin/support/availability", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.success && json.data) {
        setAvailabilityOnline(Boolean(json.data.online));
      }
    } finally {
      setAvailabilityLoading(false);
    }
  }, [token]);

  const toggleAvailability = async () => {
    const nextOnline = !availabilityOnline;
    setAvailabilitySaving(true);
    try {
      const res = await fetch("/api/v1/admin/support/availability", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ online: nextOnline }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        setAvailabilityOnline(Boolean(json.data?.online));
        onToast?.(
          "system",
          nextOnline ? "Support Chat Online" : "Support Chat Offline",
          nextOnline
            ? "Storefront customers now see Live Support Online."
            : "Storefront customers now see Offline status with system receipt acknowledgment."
        );
      } else {
        setReplyError(json.error?.message || "Failed to update support availability");
      }
    } catch (err: any) {
      setReplyError(err?.message || "Failed to update availability");
    } finally {
      setAvailabilitySaving(false);
    }
  };

  const fetchConversations = useCallback(
    async (silent = false) => {
      if (!silent) setListLoading(true);
      try {
        const params = new URLSearchParams();
        if (statusFilter !== "ALL") params.set("status", statusFilter);
        if (searchQuery.trim()) params.set("search", searchQuery.trim());
        const res = await fetch(`/api/v1/admin/support/conversations?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          throw new Error(json.error?.message || "Unable to load support inbox");
        }
        const items: SupportConversationSummary[] = Array.isArray(json.data) ? json.data : [];
        setConversations(items);
        setListError(null);
        const totalUnread = items.reduce((acc, item) => acc + (item.unreadForAdmin || 0), 0);
        onUnreadCountChange?.(totalUnread);

        if (!selectedIdRef.current && items.length > 0 && items[0]) {
          setSelectedId(items[0].id);
        }
      } catch (err: any) {
        setListError(err?.message || "Unable to load support inbox");
      } finally {
        if (!silent) setListLoading(false);
      }
    },
    [token, statusFilter, searchQuery, onUnreadCountChange]
  );

  const fetchConversationDetail = useCallback(
    async (conversationId: string, silent = false) => {
      const seq = ++detailReqSeqRef.current;
      if (!silent) setDetailLoading(true);
      try {
        const res = await fetch(`/api/v1/admin/support/conversations/${conversationId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json();
        if (seq !== detailReqSeqRef.current || selectedIdRef.current !== conversationId) {
          return;
        }
        if (res.ok && json.success && json.data) {
          setActiveConversation(json.data);
          setOrderLinkDraft(json.data.orderNumber || "");
          setConversations((prev) =>
            prev.map((c) => (c.id === conversationId ? { ...c, unreadForAdmin: 0 } : c))
          );
        }
      } finally {
        if (seq === detailReqSeqRef.current && !silent) setDetailLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    fetchAvailability();
  }, [fetchAvailability]);

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  useEffect(() => {
    if (!selectedId) {
      setActiveConversation(null);
      return;
    }
    setActiveConversation((prev) => (prev?.id === selectedId ? prev : null));
    fetchConversationDetail(selectedId);
  }, [selectedId, fetchConversationDetail]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      fetchConversations(true);
      if (selectedId) {
        fetchConversationDetail(selectedId, true);
      }
    }, 6000);
    return () => window.clearInterval(timer);
  }, [fetchConversations, fetchConversationDetail, selectedId]);

  useEffect(() => {
    if (activeConversation?.messages?.length) {
      threadEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeConversation?.messages?.length]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !replyText.trim()) return;
    setSendingReply(true);
    setReplyError(null);
    const clientMessageId = `adm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await fetch(
        `/api/v1/admin/support/conversations/${activeConversation.id}/messages`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            body: replyText.trim(),
            isInternal: isInternalNote,
            clientMessageId,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Message could not be sent");
      }
      setActiveConversation(json.data);
      setReplyText("");
      fetchConversations(true);
    } catch (err: any) {
      setReplyError(err?.message || "Message could not be sent");
    } finally {
      setSendingReply(false);
    }
  };

  const handlePatchConversation = async (patch: {
    status?: "OPEN" | "RESOLVED";
    assignedAdminId?: string | null;
    orderNumber?: string | null;
  }) => {
    if (!activeConversation) return;
    setUpdatingMeta(true);
    setReplyError(null);
    try {
      const res = await fetch(`/api/v1/admin/support/conversations/${activeConversation.id}`, {
        method: "PATCH",
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Update failed");
      }
      setActiveConversation(json.data);
      setOrderLinkDraft(json.data.orderNumber || "");
      fetchConversations(true);
    } catch (err: any) {
      setReplyError(err?.message || "Update failed");
    } finally {
      setUpdatingMeta(false);
    }
  };

  const customerLabel = (item: {
    customer?: { firstName: string | null; lastName: string | null; email: string } | null;
    guestName?: string | null;
    guestEmail?: string | null;
  }) => {
    if (item.customer) {
      const full = `${item.customer.firstName || ""} ${item.customer.lastName || ""}`.trim();
      return full || item.customer.email;
    }
    return item.guestName || item.guestEmail || "Guest Customer";
  };

  const emailLabel = (item: {
    customer?: { email: string } | null;
    guestEmail?: string | null;
  }) => item.customer?.email || item.guestEmail || "No email provided";

  return (
    <div className="space-y-4">
      {/* Top Bar: Staff Online/Offline Availability & Filters */}
      <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <Radio
              size={16}
              className={availabilityOnline ? "text-emerald-600 dark:text-emerald-400" : "text-neutral-400"}
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-900 dark:text-white">
                Human Support Desk: {availabilityLoading ? "Checking..." : availabilityOnline ? "ONLINE" : "OFFLINE"}
              </p>
              <p className="text-[11px] text-neutral-500">
                {availabilityOnline
                  ? "Customers see live staff availability; messages require manual staff replies (no AI replies)."
                  : "Customers receive a clear system acknowledgment that staff are offline and a human agent will reply."}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={availabilitySaving || availabilityLoading}
            onClick={toggleAvailability}
            data-testid="support-availability-toggle"
            className={`px-3 py-1.5 rounded text-xs font-mono font-semibold transition-colors ${
              availabilityOnline
                ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                : "bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-black"
            } disabled:opacity-50`}
          >
            {availabilityLoading
              ? "Checking..."
              : availabilitySaving
                ? "Updating..."
                : availabilityOnline
                  ? "Switch Offline"
                  : "Go Online"}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", "OPEN", "RESOLVED"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-2.5 py-1.5 text-xs font-mono rounded border transition-colors ${
                statusFilter === status
                  ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white"
                  : "bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300"
              }`}
            >
              {status}
            </button>
          ))}
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ticket, order #, email..."
              className="pl-8 pr-3 py-1.5 text-xs border border-neutral-200 dark:border-neutral-800 rounded bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white w-56 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              fetchConversations();
              if (selectedId) fetchConversationDetail(selectedId);
            }}
            className="p-1.5 border border-neutral-200 dark:border-neutral-800 rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-600 dark:text-neutral-300"
            title="Refresh Support Inbox"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      {listError && (
        <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded text-xs text-rose-700 dark:text-rose-300">
          {listError}
        </div>
      )}

      {/* Two-Column Inbox Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[580px]">
        {/* Left List */}
        <div className="lg:col-span-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col max-h-[680px]">
          <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider font-semibold text-neutral-600 dark:text-neutral-300">
              Conversations ({conversations.length})
            </span>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-900">
            {listLoading && conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500">Loading support threads...</div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-500 space-y-2">
                <MessageCircle size={24} className="mx-auto opacity-40" />
                <p>No support conversations match this filter.</p>
              </div>
            ) : (
              conversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => setSelectedId(conv.id)}
                    data-testid={`support-thread-${conv.conversationCode}`}
                    className={`w-full text-left p-3.5 transition-colors space-y-1.5 ${
                      isSelected
                        ? "bg-neutral-100 dark:bg-neutral-900"
                        : "hover:bg-neutral-50 dark:hover:bg-neutral-900/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-xs text-neutral-900 dark:text-white truncate">
                        {customerLabel(conv)}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {conv.unreadForAdmin > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-600 text-white text-[10px] font-mono font-bold">
                            {conv.unreadForAdmin}
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                            conv.status === "OPEN"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                          }`}
                        >
                          {conv.status}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-neutral-500">
                      <span>{conv.conversationCode}</span>
                      {conv.orderNumber && (
                        <span className="px-1.5 py-0.5 bg-neutral-100 dark:bg-neutral-800 rounded text-neutral-700 dark:text-neutral-300">
                          {conv.orderNumber}
                        </span>
                      )}
                    </div>
                    {conv.lastMessage && (
                      <p className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                        {conv.lastMessage.isInternal ? "[Internal] " : ""}
                        {conv.lastMessage.body}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-[10px] text-neutral-400">
                      <span>{conv.assignedAdminName || "Unassigned"}</span>
                      <span>
                        {new Date(conv.lastMessageAt).toLocaleString("en-GB", {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail & Thread */}
        <div className="lg:col-span-8 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg flex flex-col max-h-[680px]">
          {!selectedId || !activeConversation ? (
            <div className="flex-1 flex items-center justify-center p-10 text-center text-xs text-neutral-500">
              {detailLoading ? "Loading conversation..." : "Select a conversation to view details and reply manually."}
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="p-4 border-b border-neutral-200 dark:border-neutral-800 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                        {customerLabel(activeConversation)}
                      </h3>
                      <span data-testid="support-active-code" className="text-[11px] font-mono text-neutral-500">
                        {activeConversation.conversationCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold ${
                          activeConversation.status === "OPEN"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                            : "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                        }`}
                      >
                        {activeConversation.status}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500 mt-0.5">
                      {emailLabel(activeConversation)}
                      {activeConversation.subject ? ` • ${activeConversation.subject}` : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5">
                      <UserCheck size={13} className="text-neutral-400" />
                      <select
                        aria-label="Assign Staff Member"
                        disabled={updatingMeta}
                        value={activeConversation.assignedAdminId || ""}
                        onChange={(e) =>
                          handlePatchConversation({
                            assignedAdminId: e.target.value || null,
                          })
                        }
                        className="px-2 py-1 text-xs border border-neutral-200 dark:border-neutral-800 rounded bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white"
                      >
                        <option value="">Unassigned</option>
                        {activeConversation.staffList.map((staff) => (
                          <option key={staff.id} value={staff.id}>
                            {staff.name} ({staff.role})
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeConversation.status === "OPEN" ? (
                      <button
                        type="button"
                        disabled={updatingMeta}
                        onClick={() => handlePatchConversation({ status: "RESOLVED" })}
                        data-testid="support-resolve-btn"
                        className="px-3 py-1 bg-black hover:bg-neutral-800 text-white dark:bg-white dark:text-black text-xs font-medium rounded flex items-center gap-1"
                      >
                        <CheckCircle2 size={13} />
                        <span>Mark Resolved</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingMeta}
                        onClick={() => handlePatchConversation({ status: "OPEN" })}
                        data-testid="support-reopen-btn"
                        className="px-3 py-1 border border-neutral-300 dark:border-neutral-700 text-xs font-medium rounded flex items-center gap-1 text-neutral-800 dark:text-neutral-200"
                      >
                        <RotateCcw size={13} />
                        <span>Reopen</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Linked Order / Return Context */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-neutral-50 dark:bg-neutral-900/60 p-2.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={orderLinkDraft}
                      onChange={(e) => setOrderLinkDraft(e.target.value)}
                      placeholder="Link Order # (e.g. MSC-...)"
                      className="px-2 py-1 text-xs font-mono border border-neutral-200 dark:border-neutral-700 rounded bg-white dark:bg-neutral-950 text-neutral-900 dark:text-white w-44"
                    />
                    <button
                      type="button"
                      disabled={updatingMeta}
                      onClick={() =>
                        handlePatchConversation({
                          orderNumber: orderLinkDraft.trim() || null,
                        })
                      }
                      className="px-2.5 py-1 border border-neutral-300 dark:border-neutral-700 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 text-[11px] font-medium"
                    >
                      Save Order Link
                    </button>
                    {activeConversation.order && (
                      <span className="font-mono text-[11px] text-neutral-600 dark:text-neutral-300">
                        Status: <strong>{activeConversation.order.status}</strong> •{" "}
                        {Number(activeConversation.order.totalAmount).toFixed(2)}{" "}
                        {activeConversation.order.currency}
                        {activeConversation.order.returnRequests?.length
                          ? ` • Returns: ${activeConversation.order.returnRequests
                              .map((r) => `${r.returnNumber} (${r.status})`)
                              .join(", ")}`
                          : ""}
                      </span>
                    )}
                  </div>

                  {activeConversation.order?.orderNumber && (
                    <button
                      type="button"
                      onClick={() => onOpenOrder(activeConversation.order!.orderNumber)}
                      className="px-2.5 py-1 bg-neutral-900 text-white dark:bg-white dark:text-black rounded text-[11px] font-medium flex items-center gap-1"
                    >
                      <ExternalLink size={12} />
                      <span>Inspect Order</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Message Thread */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-neutral-50/50 dark:bg-neutral-950">
                {activeConversation.messages.map((msg) => {
                  if (msg.isInternal) {
                    return (
                      <div
                        key={msg.id}
                        data-testid="support-internal-note"
                        className="border border-dashed border-amber-400 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 rounded-lg p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] font-mono text-amber-800 dark:text-amber-300">
                          <span className="flex items-center gap-1 font-semibold">
                            <Lock size={11} />
                            INTERNAL STAFF NOTE (HIDDEN FROM CUSTOMER) — {msg.senderName || "Staff"}
                          </span>
                          <span>
                            {new Date(msg.createdAt).toLocaleTimeString("en-GB", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="text-neutral-800 dark:text-neutral-200 whitespace-pre-wrap">
                          {msg.body}
                        </p>
                      </div>
                    );
                  }

                  if (msg.senderType === "SYSTEM") {
                    return (
                      <div key={msg.id} className="flex justify-center">
                        <div className="max-w-lg px-3 py-1.5 rounded-full bg-neutral-200/80 dark:bg-neutral-800 text-[11px] text-neutral-700 dark:text-neutral-300 text-center">
                          <span className="font-mono uppercase text-[10px] mr-1.5 opacity-75">
                            [System Notice]
                          </span>
                          {msg.body}
                        </div>
                      </div>
                    );
                  }

                  const isAdmin = msg.senderType === "ADMIN";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isAdmin ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg px-3.5 py-2.5 text-xs space-y-1 ${
                          isAdmin
                            ? "bg-neutral-900 text-white dark:bg-neutral-100 dark:text-black"
                            : "bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-4 text-[10px] opacity-70 font-mono">
                          <span>
                            {isAdmin
                              ? `${msg.senderName || "Muschio Support"} (Staff)`
                              : `${msg.senderName || customerLabel(activeConversation)} (Customer)`}
                          </span>
                          <span>
                            {new Date(msg.createdAt).toLocaleTimeString("en-GB", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={threadEndRef} />
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSendReply}
                className="p-3 border-t border-neutral-200 dark:border-neutral-800 space-y-2 bg-white dark:bg-neutral-950"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="inline-flex rounded border border-neutral-200 dark:border-neutral-800 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setIsInternalNote(false)}
                      data-testid="support-mode-public"
                      className={`px-2.5 py-1 rounded font-medium transition-colors ${
                        !isInternalNote
                          ? "bg-black text-white dark:bg-white dark:text-black"
                          : "text-neutral-600 dark:text-neutral-400"
                      }`}
                    >
                      Customer Reply
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsInternalNote(true)}
                      data-testid="support-mode-internal"
                      className={`px-2.5 py-1 rounded font-medium transition-colors flex items-center gap-1 ${
                        isInternalNote
                          ? "bg-amber-600 text-white"
                          : "text-neutral-600 dark:text-neutral-400"
                      }`}
                    >
                      <Lock size={11} />
                      <span>Internal Note</span>
                    </button>
                  </div>
                  <span className="text-[11px] text-neutral-400">
                    {isInternalNote
                      ? "Only staff can read internal notes."
                      : "Sent live to customer without any AI rewrite."}
                  </span>
                </div>

                {replyError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{replyError}</p>
                )}

                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    data-testid="support-reply-input"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={
                      isInternalNote
                        ? "Write an internal note for staff only..."
                        : "Write your human reply to the customer..."
                    }
                    className={`flex-1 px-3 py-2 text-xs rounded border focus:outline-none resize-none ${
                      isInternalNote
                        ? "bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800 text-neutral-900 dark:text-white"
                        : "bg-white dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-900 dark:text-white"
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    data-testid="support-send-btn"
                    className={`px-4 py-2 rounded text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50 ${
                      isInternalNote
                        ? "bg-amber-600 hover:bg-amber-700 text-white"
                        : "bg-black hover:bg-neutral-800 text-white dark:bg-white dark:text-black"
                    }`}
                  >
                    <Send size={13} />
                    <span>{sendingReply ? "Sending..." : isInternalNote ? "Save Note" : "Send Reply"}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
