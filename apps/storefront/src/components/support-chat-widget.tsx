"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  X,
} from "lucide-react";
import { usePathname } from "../navigation";
import { useAuth } from "../context/auth-context";
import { useCart } from "../context/cart-context";
import { useSupportChat } from "../context/support-context";
import { customerCopy } from "../lib/customer-copy";

interface ChatMessage {
  id: string;
  senderType: "CUSTOMER" | "ADMIN" | "SYSTEM";
  senderName: string;
  body: string;
  createdAt: string;
  deliveryStatus?: "SENDING" | "FAILED" | "SENT";
  clientMessageId?: string;
}

interface ChatConversation {
  id: string;
  conversationCode: string;
  orderNumber?: string | null;
  returnRequestId?: string | null;
  subject: string;
  status: "OPEN" | "RESOLVED";
  assignedAdminName?: string | null;
  unreadForCustomer: number;
  lastMessageAt: string;
  resolvedAt?: string | null;
  messages: ChatMessage[];
}

const GUEST_TOKENS_KEY = "muschio_support_tokens";

function readGuestTokens(): Record<string, string> {
  try {
    const raw = localStorage.getItem(GUEST_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveGuestToken(conversationId: string, token: string) {
  try {
    const map = readGuestTokens();
    map[conversationId] = token;
    localStorage.setItem(GUEST_TOKENS_KEY, JSON.stringify(map));
  } catch {}
}

function getAuthHeaders(conversationId?: string): Record<string, string> {
  const headers: Record<string, string> = {};
  try {
    const jwt = localStorage.getItem("muschio_session_token");
    if (jwt) headers["Authorization"] = `Bearer ${jwt}`;
    if (conversationId) {
      const tokens = readGuestTokens();
      if (tokens[conversationId]) {
        headers["x-support-token"] = tokens[conversationId];
      }
    } else {
      const tokens = readGuestTokens();
      const firstToken = Object.values(tokens)[0];
      if (firstToken) headers["x-support-token"] = firstToken;
    }
  } catch {}
  return headers;
}

export function SupportChatWidget({ locale = "en" }: { locale?: "en" | "ar" }) {
  const isAr = locale === "ar";
  const c = useCallback((en: string, ar: string) => customerCopy(en, ar, isAr), [isAr]);
  const pathname = usePathname();
  const { user, isLoggedIn } = useAuth();
  const { itemCount } = useCart();
  const { isOpen, launchOptions, openSupportChat, closeSupportChat } = useSupportChat();

  const isPdp = typeof pathname === "string" && pathname.includes("/product/");
  const isCheckout = typeof pathname === "string" && pathname.startsWith("/checkout");
  const isExcludedFloating =
    typeof pathname === "string" &&
    (isCheckout || pathname.startsWith("/cart") || pathname.startsWith("/order-confirmation"));
  const hasFloatingCartBar = itemCount > 0 && !isPdp && !isExcludedFloating;

  const [online, setOnline] = useState(false);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [, setActiveId] = useState<string | null>(null);
  const [activeConv, setActiveConv] = useState<ChatConversation | null>(null);
  const [viewMode, setViewMode] = useState<"LIST" | "THREAD" | "NEW">("LIST");

  // New conversation form state
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [orderNumberInput, setOrderNumberInput] = useState("");
  const [subjectInput, setSubjectInput] = useState("");
  const [initialMessage, setInitialMessage] = useState("");
  const [startError, setStartError] = useState("");
  const [starting, setStarting] = useState(false);

  // Active thread composer
  const [draft, setDraft] = useState("");
  const [pendingMsgs, setPendingMsgs] = useState<ChatMessage[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [reopening, setReopening] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const totalUnread = useMemo(() => {
    return conversations.reduce((sum, conv) => sum + (conv.unreadForCustomer || 0), 0);
  }, [conversations]);

  const fetchAvailability = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/support/availability");
      const json = await res.json();
      if (json.success && json.data) {
        setOnline(Boolean(json.data.online));
      }
    } catch {}
  }, []);

  const fetchConversationsList = useCallback(async () => {
    try {
      // Query signed-in conversations + any locally saved guest conversation IDs
      const tokens = readGuestTokens();
      const jwt = localStorage.getItem("muschio_session_token");
      const results: ChatConversation[] = [];
      const seen = new Set<string>();

      if (jwt) {
        const res = await fetch("/api/v1/support/conversations", {
          headers: { Authorization: `Bearer ${jwt}` },
        });
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          for (const conv of json.data) {
            if (!seen.has(conv.id)) {
              seen.add(conv.id);
              results.push(conv);
            }
          }
        }
      }

      for (const [convId, gTok] of Object.entries(tokens)) {
        if (seen.has(convId) || !gTok) continue;
        const res = await fetch(`/api/v1/support/conversations/${encodeURIComponent(convId)}`, {
          headers: { "x-support-token": gTok },
        });
        const json = await res.json().catch(() => null);
        if (json?.success && json.data) {
          seen.add(convId);
          results.push(json.data);
        }
      }

      results.sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
      setConversations(results);
    } catch {}
  }, []);

  const fetchThread = useCallback(async (convId: string, after?: string, markRead = false) => {
    try {
      const qs = new URLSearchParams();
      if (after) qs.set("after", after);
      if (markRead) qs.set("markRead", "1");
      const res = await fetch(
        `/api/v1/support/conversations/${encodeURIComponent(convId)}${qs.toString() ? `?${qs.toString()}` : ""}`,
        { headers: getAuthHeaders(convId) },
      );
      const json = await res.json();
      if (!json.success || !json.data) return;
      const incoming = json.data as ChatConversation;

      setActiveConv((prev) => {
        if (!after || !prev || prev.id !== incoming.id) return incoming;
        const existingIds = new Set(prev.messages.map((m) => m.id));
        const merged = [...prev.messages];
        for (const m of incoming.messages) {
          if (!existingIds.has(m.id)) merged.push(m);
        }
        return { ...incoming, messages: merged };
      });
      if (markRead) {
        setConversations((prev) =>
          prev.map((cItem) => (cItem.id === convId ? { ...cItem, unreadForCustomer: 0 } : cItem)),
        );
      }
    } catch {}
  }, []);

  // Open prefill behavior when opened from Order/Return/Refund links
  useEffect(() => {
    if (!isOpen) return;
    void fetchAvailability();
    void fetchConversationsList();
    if (launchOptions.orderNumber || launchOptions.prefillMessage || launchOptions.subject) {
      setOrderNumberInput(isLoggedIn ? launchOptions.orderNumber || "" : "");
      setSubjectInput(launchOptions.subject || (launchOptions.orderNumber ? `Order ${launchOptions.orderNumber} Support` : ""));
      setInitialMessage(launchOptions.prefillMessage || "");
      if (launchOptions.guestEmail) setGuestEmail(launchOptions.guestEmail);
      setViewMode("NEW");
      setActiveId(null);
      setActiveConv(null);
    }
  }, [isOpen, isLoggedIn, launchOptions, fetchAvailability, fetchConversationsList]);

  // Initial load of existing guest/account unread indicator
  useEffect(() => {
    void fetchAvailability();
    void fetchConversationsList();
  }, [fetchAvailability, fetchConversationsList, isLoggedIn]);

  // Lightweight foreground-only polling (8s inside active thread, 25s badge check if closed with threads)
  useEffect(() => {
    if (!isOpen) {
      if (conversations.length === 0) return;
      const t = setInterval(() => {
        if (document.visibilityState === "visible") {
          void fetchConversationsList();
        }
      }, 25000);
      return () => clearInterval(t);
    }

    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchAvailability();
      if (viewMode === "THREAD" && activeConv) {
        const lastMsg = activeConv.messages[activeConv.messages.length - 1];
        void fetchThread(activeConv.id, lastMsg?.createdAt, true);
      } else {
        void fetchConversationsList();
      }
    }, 8000);
    return () => clearInterval(t);
  }, [isOpen, viewMode, activeConv, conversations.length, fetchAvailability, fetchConversationsList, fetchThread]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConv?.messages.length, pendingMsgs.length]);

  const openThread = async (convId: string) => {
    setActiveId(convId);
    setViewMode("THREAD");
    setLoadingThread(true);
    setPendingMsgs([]);
    await fetchThread(convId, undefined, true);
    setLoadingThread(false);
  };

  const handleStartConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (starting) return;
    const cleanMsg = initialMessage.trim();
    if (!cleanMsg) {
      setStartError(c("Please write a message for our team.", "يرجى كتابة رسالتك لفريق الدعم."));
      return;
    }
    setStarting(true);
    setStartError("");
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      };
      const res = await fetch("/api/v1/support/conversations", {
        method: "POST",
        headers,
        body: JSON.stringify({
          guestName: isLoggedIn ? undefined : guestName.trim() || undefined,
          guestEmail: isLoggedIn ? user?.email : guestEmail.trim() || undefined,
          orderNumber: isLoggedIn ? orderNumberInput.trim() || undefined : undefined,
          returnRequestId: isLoggedIn ? launchOptions.returnRequestId || undefined : undefined,
          subject: subjectInput.trim() || undefined,
          message: cleanMsg,
          clientMessageId: `start-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Unable to start conversation");
      }
      const { conversation, guestToken } = json.data;
      if (guestToken && conversation?.id) {
        saveGuestToken(conversation.id, guestToken);
      }
      setInitialMessage("");
      setSubjectInput("");
      setOrderNumberInput("");
      setActiveConv(conversation);
      setActiveId(conversation.id);
      setViewMode("THREAD");
      setConversations((prev) => [conversation, ...prev.filter((cItem) => cItem.id !== conversation.id)]);
    } catch (err: any) {
      setStartError(err?.message || c("Could not send message. Please try again.", "تعذر إرسال الرسالة. يرجى المحاولة مرة أخرى."));
    } finally {
      setStarting(false);
    }
  };

  const transmitMessage = async (convId: string, text: string, clientMessageId: string) => {
    const optimistic: ChatMessage = {
      id: clientMessageId,
      clientMessageId,
      senderType: "CUSTOMER",
      senderName: isLoggedIn ? user?.name || "You" : guestName || "You",
      body: text,
      createdAt: new Date().toISOString(),
      deliveryStatus: "SENDING",
    };

    setPendingMsgs((prev) => [
      ...prev.filter((m) => m.clientMessageId !== clientMessageId),
      optimistic,
    ]);

    try {
      const res = await fetch(`/api/v1/support/conversations/${encodeURIComponent(convId)}/messages`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(convId),
        },
        body: JSON.stringify({ body: text, clientMessageId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error?.message || "Failed to send");
      }
      setPendingMsgs((prev) => prev.filter((m) => m.clientMessageId !== clientMessageId));
      if (json.data?.conversation) {
        setActiveConv(json.data.conversation);
        setConversations((prev) =>
          prev.map((cItem) => (cItem.id === convId ? json.data.conversation : cItem)),
        );
      } else {
        await fetchThread(convId, undefined, true);
      }
    } catch {
      setPendingMsgs((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId ? { ...m, deliveryStatus: "FAILED" } : m,
        ),
      );
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConv) return;
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    const clientMessageId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await transmitMessage(activeConv.id, text, clientMessageId);
  };

  const handleReopen = async () => {
    if (!activeConv || reopening) return;
    setReopening(true);
    try {
      const res = await fetch(`/api/v1/support/conversations/${encodeURIComponent(activeConv.id)}/reopen`, {
        method: "POST",
        headers: getAuthHeaders(activeConv.id),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setActiveConv(json.data);
      }
    } finally {
      setReopening(false);
    }
  };

  const bottomClass = hasFloatingCartBar
    ? "bottom-[calc(6.25rem+env(safe-area-inset-bottom))] md:bottom-6"
    : isPdp
      ? "bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6"
      : "bottom-[calc(1.25rem+env(safe-area-inset-bottom))] md:bottom-6";

  return (
    <>
      {/* Floating Support Launcher (hidden over checkout actions so checkout CTAs remain 100% clear) */}
      {!isOpen && !isExcludedFloating && (
        <aside
          aria-label={c("Human Customer Support", "دعم العملاء")}
          className={`fixed ${bottomClass} start-4 md:start-6 z-30 pointer-events-auto`}
        >
          <button
            type="button"
            data-testid="support-chat-launcher"
            onClick={() => openSupportChat()}
            className="group relative flex items-center gap-2.5 h-12 px-4 rounded-full bg-luxury-text text-luxury-canvas border border-luxury-border shadow-lg hover:opacity-95 transition-all"
          >
            <MessageCircle size={18} className="shrink-0" />
            <span className="text-xs font-medium tracking-wide hidden sm:inline">
              {c("Support", "خدمة العملاء")}
            </span>
            <span
              className={`w-2 h-2 rounded-full ${online ? "bg-emerald-400" : "bg-neutral-400"}`}
              title={online ? c("Staff Online", "متاح الآن") : c("Team Offline", "غير متصل حالياً")}
            />
            {totalUnread > 0 && (
              <span
                data-testid="support-unread-badge"
                className="min-w-[18px] h-[18px] px-1 rounded-full bg-accent text-white text-[10px] font-mono font-bold flex items-center justify-center"
              >
                {totalUnread}
              </span>
            )}
          </button>
        </aside>
      )}

      {/* Persistent Human Support Drawer */}
      {isOpen && (
        <div
          role="dialog"
          aria-label={c("Customer Support", "دعم العملاء")}
          className="fixed bottom-4 start-4 end-4 sm:end-auto sm:w-[390px] max-w-[calc(100vw-2rem)] h-[540px] max-h-[80vh] z-50 bg-luxury-surface border border-luxury-border shadow-2xl rounded-sm flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 bg-luxury-text text-luxury-canvas flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {viewMode !== "LIST" && (
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("LIST");
                    setActiveId(null);
                    setActiveConv(null);
                    void fetchConversationsList();
                  }}
                  className="p-1 hover:opacity-75"
                  aria-label={c("Back to conversations", "العودة للمحادثات")}
                >
                  <ChevronLeft size={16} className="rtl:rotate-180" />
                </button>
              )}
              <div className="min-w-0">
                <div className="font-serif text-sm font-medium truncate">
                  {c("Muschio Client Support", "فريق دعم عملاء موسكيو")}
                </div>
                <div className="flex items-center gap-1.5 text-[10px] opacity-85">
                  <span className={`w-1.5 h-1.5 rounded-full ${online ? "bg-emerald-400" : "bg-amber-300"}`} />
                  <span>
                    {online
                      ? c("Human support online", "فريق الدعم البشري متاح الآن")
                      : c("Team offline · A specialist will reply here", "الفريق غير متصل · سيرد عليك أحد المختصين هنا")}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={closeSupportChat}
              className="p-1.5 hover:opacity-75"
              aria-label={c("Close support", "إغلاق")}
            >
              <X size={16} />
            </button>
          </div>

          {/* Body */}
          {viewMode === "LIST" && (
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              <button
                type="button"
                data-testid="support-start-new-btn"
                onClick={() => setViewMode("NEW")}
                className="w-full py-2.5 px-4 bg-luxury-text text-luxury-canvas text-xs uppercase tracking-wider font-medium flex items-center justify-center gap-2 hover:opacity-90"
              >
                <Plus size={14} />
                <span>{c("Start New Conversation", "بدء محادثة جديدة")}</span>
              </button>

              {conversations.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-xs text-luxury-muted">
                  <MessageCircle size={28} className="mx-auto opacity-40" />
                  <p>{c("No support conversations yet.", "لا توجد محادثات سابقة.")}</p>
                  <p className="text-[11px] opacity-80">
                    {c(
                      "Send a message directly to our human support specialists.",
                      "تواصل مباشرة مع فريق خدمة العملاء.",
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {conversations.map((conv) => (
                    <button
                      key={conv.id}
                      type="button"
                      data-testid={`support-thread-item-${conv.conversationCode}`}
                      onClick={() => void openThread(conv.id)}
                      className="w-full text-start p-3 border border-luxury-border bg-luxury-canvas hover:border-luxury-text transition-colors space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-semibold text-luxury-text">
                          {conv.conversationCode}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {conv.unreadForCustomer > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-accent text-white text-[10px] font-mono font-bold">
                              {conv.unreadForCustomer}
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-mono uppercase ${
                              conv.status === "RESOLVED"
                                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {conv.status === "RESOLVED" ? c("Resolved", "مغلقة") : c("Open", "مفتوحة")}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs font-medium text-luxury-text truncate">{conv.subject}</p>
                      {conv.orderNumber && (
                        <span className="text-[10px] font-mono text-accent block">
                          {c("Order", "الطلب")}: {conv.orderNumber}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {viewMode === "NEW" && (
            <form onSubmit={handleStartConversation} className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {startError && (
                <div className="p-2.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle size={14} className="shrink-0" />
                  <span>{startError}</span>
                </div>
              )}

              {!isLoggedIn && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-luxury-muted mb-1">
                      {c("Your Name", "الاسم")}
                    </label>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder={c("Optional", "اختياري")}
                      className="w-full p-2 border border-luxury-border bg-luxury-canvas text-luxury-text text-xs focus:outline-none focus:border-luxury-text"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-luxury-muted mb-1">
                      {c("Email", "البريد الإلكتروني")}
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="w-full p-2 border border-luxury-border bg-luxury-canvas text-luxury-text text-xs focus:outline-none focus:border-luxury-text"
                    />
                  </div>
                </div>
              )}

              {isLoggedIn ? (
                <div>
                  <label className="block text-[11px] font-medium text-luxury-muted mb-1">
                    {c("Order Number (Optional)", "رقم الطلب (اختياري)")}
                  </label>
                  <input
                    type="text"
                    value={orderNumberInput}
                    onChange={(e) => setOrderNumberInput(e.target.value)}
                    placeholder="MSC-2026-..."
                    className="w-full p-2 border border-luxury-border bg-luxury-canvas text-luxury-text text-xs font-mono focus:outline-none focus:border-luxury-text"
                  />
                </div>
              ) : launchOptions.orderNumber ? (
                <p className="p-2.5 border border-luxury-border bg-luxury-surface2 text-[11px] leading-relaxed text-luxury-muted">
                  {c(
                    "Sign in to securely link this order. You can still send a general message now.",
                    "سجّل الدخول لربط هذا الطلب بأمان. لا يزال بإمكانك إرسال رسالة عامة الآن.",
                  )}
                </p>
              ) : null}

              <div>
                <label className="block text-[11px] font-medium text-luxury-muted mb-1">
                  {c("Subject", "الموضوع")}
                </label>
                <input
                  type="text"
                  value={subjectInput}
                  onChange={(e) => setSubjectInput(e.target.value)}
                  placeholder={c("How can we help?", "كيف يمكننا مساعدتك؟")}
                  className="w-full p-2 border border-luxury-border bg-luxury-canvas text-luxury-text text-xs focus:outline-none focus:border-luxury-text"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-luxury-muted mb-1">
                  {c("Message *", "الرسالة *")}
                </label>
                <textarea
                  rows={4}
                  required
                  data-testid="support-new-message-input"
                  value={initialMessage}
                  onChange={(e) => setInitialMessage(e.target.value)}
                  placeholder={c("Write your message to our support team...", "اكتب رسالتك لفريق الدعم البشري...")}
                  className="w-full p-2.5 border border-luxury-border bg-luxury-canvas text-luxury-text text-xs focus:outline-none focus:border-luxury-text"
                />
              </div>

              <button
                type="submit"
                disabled={starting}
                data-testid="support-start-submit"
                className="w-full py-2.5 bg-luxury-text text-luxury-canvas text-xs uppercase tracking-wider font-medium flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {starting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{c("Send to Support Team", "إرسال لفريق الدعم")}</span>
              </button>
            </form>
          )}

          {viewMode === "THREAD" && (
            <>
              {activeConv && (
                <div className="px-4 py-2 border-b border-luxury-border bg-luxury-surface2 flex items-center justify-between gap-2 text-[11px] shrink-0">
                  <div className="min-w-0 truncate">
                    <span className="font-mono font-semibold text-luxury-text">{activeConv.conversationCode}</span>
                    {activeConv.orderNumber && (
                      <span className="ms-2 font-mono text-accent">#{activeConv.orderNumber}</span>
                    )}
                  </div>
                  <span
                    className={`px-2 py-0.5 font-mono uppercase text-[10px] ${
                      activeConv.status === "RESOLVED"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {activeConv.status === "RESOLVED" ? c("Resolved", "مغلقة") : c("Open", "مفتوحة")}
                  </span>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
                {loadingThread && !activeConv ? (
                  <div className="flex items-center justify-center h-full text-luxury-muted">
                    <Loader2 size={20} className="animate-spin" />
                  </div>
                ) : (
                  <>
                    {[...(activeConv?.messages || []), ...pendingMsgs].map((msg) => {
                      const isCust = msg.senderType === "CUSTOMER";
                      const isSys = msg.senderType === "SYSTEM";
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isCust ? "items-end" : "items-start"} space-y-1`}
                        >
                          <div className="flex items-center gap-1.5 text-[10px] text-luxury-muted">
                            <span className="font-medium">
                              {isCust
                                ? c("You", "أنت")
                                : isSys
                                  ? c("System Acknowledgment", "إشعار نظام تلقائي")
                                  : msg.senderName}
                            </span>
                            <span className="font-mono">
                              {new Date(msg.createdAt).toLocaleTimeString(isAr ? "ar-AE" : "en-AE", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>

                          <div
                            className={`max-w-[85%] px-3 py-2 rounded-sm whitespace-pre-wrap break-words leading-relaxed ${
                              isCust
                                ? "bg-luxury-text text-luxury-canvas"
                                : isSys
                                  ? "bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 italic"
                                  : "bg-luxury-surface2 border border-luxury-border text-luxury-text"
                            }`}
                          >
                            {msg.body}
                          </div>

                          {msg.deliveryStatus === "SENDING" && (
                            <span className="text-[10px] text-luxury-muted">{c("Sending…", "جاري الإرسال…")}</span>
                          )}
                          {msg.deliveryStatus === "FAILED" && msg.clientMessageId && activeConv && (
                            <button
                              type="button"
                              onClick={() =>
                                void transmitMessage(activeConv.id, msg.body, msg.clientMessageId!)
                              }
                              className="text-[10px] text-rose-600 hover:underline flex items-center gap-1"
                            >
                              <RefreshCw size={10} />
                              <span>{c("Failed to send · Tap to retry", "فشل الإرسال · اضغط للمحاولة مرة أخرى")}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </>
                )}
              </div>

              {activeConv?.status === "RESOLVED" ? (
                <div className="p-3 border-t border-luxury-border bg-luxury-surface2 text-center space-y-2 shrink-0">
                  <div className="flex items-center justify-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300 font-medium">
                    <CheckCircle2 size={14} />
                    <span>{c("This conversation has been marked resolved.", "تم إغلاق هذه المحادثة بعد حل الاستفسار.")}</span>
                  </div>
                  <button
                    type="button"
                    data-testid="support-reopen-btn"
                    onClick={() => void handleReopen()}
                    disabled={reopening}
                    className="w-full py-2 border border-luxury-text text-luxury-text text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-luxury-text hover:text-luxury-canvas transition-colors"
                  >
                    <RotateCcw size={12} />
                    <span>{c("Need Further Help? Reopen Conversation", "هل تحتاج مساعدة إضافية؟ إعادة فتح المحادثة")}</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSendReply}
                  className="p-3 border-t border-luxury-border bg-luxury-surface flex items-center gap-2 shrink-0"
                >
                  <input
                    type="text"
                    data-testid="support-reply-input"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={c("Type a message…", "اكتب رسالتك هنا…")}
                    className="flex-1 p-2 border border-luxury-border bg-luxury-canvas text-xs text-luxury-text focus:outline-none focus:border-luxury-text"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || !activeConv}
                    data-testid="support-reply-submit"
                    aria-label={c("Send message", "إرسال")}
                    className="p-2 bg-luxury-text text-luxury-canvas disabled:opacity-40"
                  >
                    <Send size={14} className="rtl:-scale-x-100" />
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}
