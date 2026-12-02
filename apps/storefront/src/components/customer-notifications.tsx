"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, ExternalLink, MailCheck, RefreshCw } from "lucide-react";
import { Link } from "../navigation";
import { muschioApi } from "../lib/api";
import { useAuth } from "../context/auth-context";
import { customerCopy } from "../lib/customer-copy";

export interface CustomerNotificationItem {
  id: string;
  orderId?: string | null;
  orderNumber?: string | null;
  returnRequestId?: string | null;
  supportConversationId?: string | null;
  eventType: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  actionUrl?: string | null;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export function useCustomerNotifications(enabled: boolean) {
  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);

  const refresh = useCallback(async (silent = false) => {
    if (!enabled || inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) setLoading(true);
    try {
      const data = await muschioApi.getMyNotifications();
      if (data) {
        setNotifications(data.notifications || []);
        setUnreadCount(Number(data.unreadCount || 0));
      }
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, [enabled]);

  const markRead = useCallback(async (notificationId?: string) => {
    if (!enabled) return;
    await muschioApi.markNotificationRead(
      notificationId ? { notificationId } : { markAll: true },
    );
    await refresh(true);
  }, [enabled, refresh]);

  useEffect(() => {
    if (!enabled) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    void refresh(false);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refresh(true);
      }
    }, 4500);

    const handleResume = () => {
      if (document.visibilityState === "visible") {
        void refresh(true);
      }
    };
    window.addEventListener("focus", handleResume);
    window.addEventListener("online", handleResume);
    document.addEventListener("visibilitychange", handleResume);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleResume);
      window.removeEventListener("online", handleResume);
      document.removeEventListener("visibilitychange", handleResume);
    };
  }, [enabled, refresh]);

  return { notifications, unreadCount, loading, refresh, markRead };
}

export function CustomerNotificationBell({ isAr }: { isAr: boolean }) {
  const { isLoggedIn } = useAuth();
  const c = useCallback((en: string, ar: string) => customerCopy(en, ar, isAr), [isAr]);
  const { notifications, unreadCount, refresh, markRead } = useCustomerNotifications(isLoggedIn);
  const [open, setOpen] = useState(false);

  if (!isLoggedIn) return null;

  return (
    <div className="relative">
      <button
        type="button"
        data-testid="customer-notif-bell"
        onClick={() => {
          setOpen((v) => !v);
          void refresh(true);
        }}
        aria-label={c("Notifications", "الإشعارات")}
        className="desktop-utility relative flex items-center justify-center p-1.5 text-luxury-text hover:text-accent transition-colors"
      >
        <Bell size={19} />
        {unreadCount > 0 && (
          <span
            data-testid="customer-notif-unread-badge"
            className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-white text-[10px] font-mono font-bold flex items-center justify-center leading-none"
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          data-testid="customer-notif-popover"
          className="absolute end-0 mt-2 w-80 sm:w-96 max-h-[420px] flex flex-col bg-luxury-canvas border border-luxury-border shadow-2xl z-50"
        >
          <div className="px-4 py-3 border-b border-luxury-border flex items-center justify-between bg-luxury-surface">
            <span className="text-xs font-semibold uppercase tracking-wider text-luxury-text">
              {c("Notifications", "الإشعارات")} {unreadCount > 0 ? `(${unreadCount})` : ""}
            </span>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  data-testid="customer-notif-mark-all"
                  onClick={() => void markRead()}
                  className="text-[11px] text-accent hover:underline flex items-center gap-1"
                >
                  <CheckCheck size={12} />
                  <span>{c("Mark all read", "تحديد الكل كمقروء")}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-xs text-luxury-muted hover:text-luxury-text px-1"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="overflow-y-auto divide-y divide-luxury-border">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-luxury-muted">
                {c("No notifications yet.", "لا توجد إشعارات بعد.")}
              </div>
            ) : (
              notifications.slice(0, 12).map((n) => (
                <div
                  key={n.id}
                  data-testid={`customer-notif-item-${n.eventType}`}
                  className={`p-3.5 text-xs space-y-1 transition-colors ${
                    n.isRead ? "bg-luxury-canvas" : "bg-accent/5"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-luxury-text">
                      {isAr ? n.titleAr : n.titleEn}
                    </span>
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-accent shrink-0 mt-1" />
                    )}
                  </div>
                  <p className="text-[11px] text-luxury-muted leading-relaxed">
                    {isAr ? n.bodyAr : n.bodyEn}
                  </p>
                  <div className="flex items-center justify-between pt-1 text-[10px] font-mono text-luxury-muted">
                    <span>{new Date(n.createdAt).toLocaleString("en-GB")}</span>
                    <div className="flex items-center gap-2">
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className="text-accent hover:underline"
                        >
                          {c("Read", "مقروء")}
                        </button>
                      )}
                      {n.actionUrl && (
                        <Link
                          href={n.actionUrl.replace(/^\/(en|ar)/, "") || "/orders"}
                          onClick={() => {
                            if (!n.isRead) void markRead(n.id);
                            setOpen(false);
                          }}
                          className="text-luxury-text hover:text-accent inline-flex items-center gap-0.5 font-semibold"
                        >
                          <span>{n.orderNumber || c("View", "عرض")}</span>
                          <ExternalLink size={10} />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          <Link
            href="/account#notifications"
            onClick={() => setOpen(false)}
            className="p-2.5 text-center text-[11px] font-medium border-t border-luxury-border bg-luxury-surface text-luxury-text hover:text-accent"
          >
            {c("View full notification history →", "عرض سجل الإشعارات الكامل ←")}
          </Link>
        </div>
      )}
    </div>
  );
}

export function CustomerNotificationsHistory({ isAr }: { isAr: boolean }) {
  const { isLoggedIn } = useAuth();
  const c = useCallback((en: string, ar: string) => customerCopy(en, ar, isAr), [isAr]);
  const { notifications, unreadCount, loading, refresh, markRead } = useCustomerNotifications(isLoggedIn);

  if (!isLoggedIn) return null;

  return (
    <div id="notifications" data-testid="account-notifications-history" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-luxury-border">
        <div>
          <span className="eyebrow mb-1">
            {c("REAL-TIME ACCOUNT UPDATES", "تحديثات الحساب الفورية")}
          </span>
          <h2 className="font-serif text-2xl text-luxury-text font-normal flex items-center gap-2">
            <span>{c("Notification History", "سجل الإشعارات")}</span>
            {unreadCount > 0 && (
              <span className="text-xs font-mono px-2 py-0.5 bg-accent text-white rounded-full">
                {unreadCount} {c("Unread", "غير مقروء")}
              </span>
            )}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markRead()}
              className="editorial-button-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
            >
              <CheckCheck size={14} />
              <span>{c("Mark All Read", "تحديد الكل كمقروء")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void refresh(false)}
            className="p-2 border border-luxury-border text-luxury-muted hover:text-luxury-text"
            title={c("Refresh", "تحديث")}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <div className="p-8 border border-luxury-border bg-luxury-surface text-center space-y-2 text-xs text-luxury-muted">
          <MailCheck size={24} className="mx-auto opacity-50" />
          <p>{c("Order, return, refund, and concierge updates appear here automatically.", "ستظهر تحديثات الطلبات والاسترجاع والاسترداد هنا تلقائياً.")}</p>
        </div>
      ) : (
        <div className="divide-y divide-luxury-border border border-luxury-border bg-luxury-surface">
          {notifications.map((n) => (
            <div
              key={n.id}
              data-testid={`account-notif-${n.eventType}`}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                n.isRead ? "bg-luxury-canvas/50" : "bg-accent/5"
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-accent shrink-0" />}
                  <span className="font-medium text-sm text-luxury-text">
                    {isAr ? n.titleAr : n.titleEn}
                  </span>
                  {n.orderNumber && (
                    <span className="text-[11px] font-mono px-1.5 py-0.5 border border-luxury-border text-luxury-muted">
                      {n.orderNumber}
                    </span>
                  )}
                </div>
                <p className="text-xs text-luxury-muted leading-relaxed">
                  {isAr ? n.bodyAr : n.bodyEn}
                </p>
                <span className="text-[10px] font-mono text-luxury-muted block">
                  {new Date(n.createdAt).toLocaleString("en-GB")} • {n.isRead ? c("Read", "مقروء") : c("Unread", "جديد")}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => void markRead(n.id)}
                    className="px-3 py-1.5 border border-luxury-border text-[11px] hover:border-luxury-text text-luxury-text"
                  >
                    {c("Mark Read", "تحديد كمقروء")}
                  </button>
                )}
                {n.actionUrl && (
                  <Link
                    href={n.actionUrl.replace(/^\/(en|ar)/, "") || "/orders"}
                    onClick={() => {
                      if (!n.isRead) void markRead(n.id);
                    }}
                    className="px-3 py-1.5 bg-luxury-text text-luxury-canvas text-[11px] inline-flex items-center gap-1"
                  >
                    <span>{c("Open Order", "فتح الطلب")}</span>
                    <ExternalLink size={11} />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
