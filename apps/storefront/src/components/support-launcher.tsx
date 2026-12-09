"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowUpRight, ChevronUp, MessageCircle } from "lucide-react";
import { customerCopy } from "../lib/customer-copy";

type SupportSettings = {
  whatsappNumber?: string | null;
  whatsappDefaultMsg?: string | null;
} | null;

interface SupportLauncherProps {
  locale: "en" | "ar";
  settings?: SupportSettings;
  bottomClass: string;
  online: boolean;
  totalUnread: number;
  triggerRef: RefObject<HTMLButtonElement>;
  onOpenChat: () => void;
}

const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const actionClass = `flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-medium text-luxury-text transition-colors hover:bg-luxury-surface2 motion-reduce:transition-none ${focusClass}`;

export function SupportLauncher({ locale, settings, bottomClass, online, totalUnread, triggerRef, onOpenChat }: SupportLauncherProps) {
  const [expanded, setExpanded] = useState(false);
  const root = useRef<HTMLElement>(null);
  const isAr = locale === "ar";
  const c = (en: string, ar: string) => customerCopy(en, ar, isAr);
  const number = (settings?.whatsappNumber || "971543731674").replace(/[^0-9]/g, "");
  const message = settings?.whatsappDefaultMsg || c(
    "Hello Muschio Haute Parfumerie, I would like to inquire about your fragrance collection.",
    "مرحباً بكم في مسكيو للعطور الفاخرة، أود الاستفسار عن مجموعة العطور.",
  );
  const whatsappUrl = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;

  useEffect(() => {
    if (!expanded) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setExpanded(false);
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [expanded]);

  return (
    <aside
      ref={root}
      aria-label={c("Customer Help", "مساعدة العملاء")}
      className={`fixed ${bottomClass} end-4 z-30 md:end-6`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !expanded) return;
        event.stopPropagation();
        setExpanded(false);
        triggerRef.current?.focus();
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        data-testid="support-chat-launcher"
        aria-expanded={expanded}
        aria-controls="storefront-help-options"
        onClick={() => setExpanded(!expanded)}
        className={`flex min-h-11 items-center gap-2 rounded-full border border-luxury-border bg-luxury-text px-3.5 text-sm font-medium text-luxury-canvas shadow-md transition-opacity hover:opacity-90 motion-reduce:transition-none ${focusClass}`}
      >
        <MessageCircle size={17} aria-hidden="true" />
        {c("Help", "مساعدة")}
        {totalUnread > 0 && (
          <span data-testid="support-unread-badge" className="rounded-full bg-accent px-1.5 text-xs text-white">
            <span className="sr-only">{c("Unread messages", "رسائل غير مقروءة")}</span>
            {totalUnread}
          </span>
        )}
        <ChevronUp size={15} aria-hidden="true" className={`transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`} />
      </button>
      <div
        id="storefront-help-options"
        hidden={!expanded}
        className="absolute bottom-full end-0 mb-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-luxury-border bg-luxury-surface p-1.5 shadow-lg motion-safe:animate-slide-up"
      >
        <button type="button" onClick={onOpenChat} className={actionClass}>
          <MessageCircle size={18} className="shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0 flex-1">{c("Chat with us", "تحدث معنا")}</span>
          {online && <span role="img" aria-label={c("Online", "متاح الآن")} className="size-2 shrink-0 rounded-full bg-emerald-500" />}
        </button>
        <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className={actionClass}
          onClick={() => {
            setExpanded(false);
            triggerRef.current?.focus();
          }}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" className="shrink-0 fill-current text-accent">
            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
          </svg>
          <span className="min-w-0 flex-1">WhatsApp</span>
          <ArrowUpRight size={15} aria-hidden="true" className="shrink-0 text-luxury-muted rtl:-scale-x-100" />
        </a>
      </div>
    </aside>
  );
}
