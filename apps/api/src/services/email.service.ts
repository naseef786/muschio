/**
 * Muschio Haute Parfumerie — Senior Fullstack Enterprise Transactional Email Service
 * 
 * Production-ready delivery engine supporting:
 * 1. Custom SMTP via Nodemailer (Zoho, Gmail / Google Workspace, AWS SES, Microsoft 365, cPanel)
 * 2. SendGrid REST API v3 (via native fetch)
 * 3. RFC-compliant multipart/alternative MIME formatting (HTML + Auto-generated Plain Text for spam resistance)
 * 4. Comprehensive XSS / HTML Injection sanitization on all dynamic parameters
 * 5. Luxury bilingual (EN/AR) responsive email design system
 * 6. Graceful development simulation mode with structured logging
 */

import nodemailer, { Transporter } from "nodemailer";
import {
  computeOrderItemPricing,
  computeOrderPricingSummary,
  formatOrderDiscountLabel,
  formatOrderMoney,
  formatOrderVatLabel,
} from "@muschio/types";
import { applicationEnvironment } from "../config/runtime-env";
import { renderBrandedEmail, escapeEmailHtml, emailLogoUrl, emailSiteUrl, emailDetails, emailParagraph, emailButton, type BrandedEmailOptions } from "./email-template";

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  disposition?: "attachment" | "inline";
  contentId?: string;
}

export interface SendEmailParams {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
  headers?: Record<string, string>;
  attachments?: EmailAttachment[];
}

export interface EmailServiceStatus {
  provider: "sendgrid" | "smtp" | "none";
  configured: boolean;
  from: string;
  replyTo?: string;
  missing?: string[];
}

export class EmailService {
  private static cachedTransporter: Transporter | null = null;
  private static cachedTransporterConfig: string | null = null;
  private static logoCache = new Map<string, Promise<Buffer | null>>();

  public static renderBrandedEmail(options: BrandedEmailOptions): string {
    return renderBrandedEmail({ replyTo: this.getReplyToEmail().replace(/^.*<([^>]+)>.*$/, "$1"), ...options });
  }

  private static async getLogoContent(): Promise<Buffer | null> {
    const url = emailLogoUrl();
    if (!this.logoCache.has(url)) this.logoCache.set(url, (async () => {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
        if (!response.ok || !response.headers.get("content-type")?.includes("image/png")) return null;
        const data = Buffer.from(await response.arrayBuffer());
        return data.length <= 1_000_000 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? data : null;
      } catch { return null; }
    })());
    const content = await this.logoCache.get(url)!;
    if (!content) this.logoCache.delete(url);
    return content;
  }

  public static deliveryMode(): "disabled" | "allowlist" | "live" {
    if (applicationEnvironment() === "production") return "live";
    return process.env.EMAIL_DELIVERY_MODE === "allowlist" ? "allowlist" : "disabled";
  }

  public static recipientAllowed(address: string): boolean {
    if (this.deliveryMode() === "live") return true;
    if (this.deliveryMode() === "disabled") return false;
    const allowed = (process.env.EMAIL_TEST_RECIPIENTS || "")
      .split(",")
      .map((recipient) => recipient.trim().toLowerCase())
      .filter(Boolean);
    return allowed.includes(address.trim().toLowerCase());
  }

  /**
   * Comprehensive HTML entity escape to prevent HTML injection / XSS in webmail clients
   */
  public static escapeHtml(value: any): string {
    return escapeEmailHtml(value);
  }

  /**
   * Converts HTML markup to a clean plain text alternative for multipart MIME deliverability
   */
  public static stripHtmlToText(html: string): string {
    return html
      .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, "")
      .replace(/<div\b[^>]*data-email-preheader[^>]*>[\s\S]*?<\/div>/gi, "")
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
      .replace(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
      .replace(/<br\s*[\/]?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<\/h[1-6]>/gi, "\n\n")
      .replace(/<\/t[dh]>/gi, "\t")
      .replace(/<\/tr>/gi, "\n")
      .replace(/<\/li>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/&copy;/gi, "©")
      .replace(/&middot;/gi, "·")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  private static getSendGridKey(): string | undefined {
    return process.env.SENDGRID_API_KEY;
  }

  public static getSmtpConfig() {
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    if (host && user && pass) {
      const port = Number(process.env.SMTP_PORT || 587);
      const secure = process.env.SMTP_SECURE === "true" || port === 465;
      return {
        host,
        port,
        secure,
        auth: { user, pass },
      };
    }
    return null;
  }

  public static getAdminEmail(): string {
    return process.env.ADMIN_NOTIFICATION_EMAIL || "concierge@muschio.ae";
  }

  public static getFromEmail(): string {
    return (
      process.env.EMAIL_FROM ||
      process.env.SMTP_FROM ||
      "Muschio Haute Parfumerie <orders@muschio.ae>"
    );
  }

  public static getReplyToEmail(): string {
    return (
      process.env.EMAIL_REPLY_TO ||
      process.env.SUPPORT_EMAIL ||
      process.env.ADMIN_NOTIFICATION_EMAIL ||
      "concierge@muschio.ae"
    );
  }

  public static getStatus(): EmailServiceStatus {
    const from = this.getFromEmail();
    const replyTo = this.getReplyToEmail();
    if (this.getSendGridKey()) {
      return { provider: "sendgrid", configured: true, from, replyTo };
    }
    if (this.getSmtpConfig()) {
      return { provider: "smtp", configured: true, from, replyTo };
    }
    return {
      provider: "none",
      configured: false,
      from,
      replyTo,
      missing: ["SENDGRID_API_KEY", "or SMTP_HOST, SMTP_USER, SMTP_PASS"],
    };
  }

  /**
   * Returns a singleton nodemailer transporter to avoid reconnect overhead per email
   */
  private static getTransporter(config: any): Transporter {
    const configKey = `${config.host}:${config.port}:${config.auth.user}`;
    if (!this.cachedTransporter || this.cachedTransporterConfig !== configKey) {
      this.cachedTransporter = nodemailer.createTransport({
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        ...config,
      });
      this.cachedTransporterConfig = configKey;
    }
    return this.cachedTransporter;
  }

  /**
   * Core transmission handler with SendGrid API -> SMTP -> Simulation Fallback
   */
  public static async sendEmail({ to, subject, html, text, from, replyTo, headers, attachments }: SendEmailParams): Promise<{
    success: boolean;
    simulated: boolean;
    provider?: string;
    id?: string;
    error?: any;
    message?: string;
  }> {
    const sanitizeHeader = (value: string): string => value.replace(/[\r\n]+/g, " ").trim();
    const fromAddress = sanitizeHeader(from || this.getFromEmail());
    const replyToAddress = sanitizeHeader(replyTo || this.getReplyToEmail());
    const toAddresses = (Array.isArray(to) ? to : [to]).map((addr) => sanitizeHeader(String(addr)));
    const safeSubject = sanitizeHeader(subject);
    if (!html.includes('data-muschio-email="v1"')) {
      html = this.renderBrandedEmail({ title: safeSubject, bodyHtml: html, audience: toAddresses.every((address) => address.toLowerCase() === this.getAdminEmail().toLowerCase()) ? "admin" : "customer" });
    }
    const plainText = text || this.stripHtmlToText(html);
    const mergedHeaders = {
      "X-Muschio-Transactional": "true",
      "Auto-Submitted": "auto-generated",
      ...(headers || {}),
    };

    if (!toAddresses.length || toAddresses.some((address) => !this.recipientAllowed(address))) {
      console.log("[Muschio Email Service] Delivery simulated by local recipient policy.");
      return {
        success: true,
        simulated: true,
        provider: "none",
        message: "Local email delivery is disabled or the recipient is not allowlisted.",
        id: `sim-${Date.now()}`,
      };
    }

    // 1. SendGrid API (Native REST fetch, non-blocking)
    const sendGridKey = this.getSendGridKey();
    const smtpConfig = this.getSmtpConfig();
    const logo = (sendGridKey || smtpConfig) ? await this.getLogoContent() : null;
    const deliveryHtml = logo ? html.replace(`src="${this.escapeHtml(emailLogoUrl())}"`, 'src="cid:muschio-logo"') : html;
    if (sendGridKey) {
      try {
        const fromEmailOnly = fromAddress.replace(/^.*<([^>]+)>.*$/, "$1").trim();
        const res = await fetch("https://api.sendgrid.com/v3/mail/send", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${sendGridKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            personalizations: [{ to: toAddresses.map((email) => ({ email })) }],
            from: { email: fromEmailOnly, name: "Muschio Haute Parfumerie" },
            reply_to: { email: replyToAddress.replace(/^.*<([^>]+)>.*$/, "$1").trim() },
            subject: safeSubject,
            headers: mergedHeaders,
            tracking_settings: {
              subscription_tracking: { enable: false },
            },
            ...(logo || (attachments && attachments.length > 0)
              ? {
                  attachments: [
                    ...(logo
                      ? [{ content: logo.toString("base64"), filename: "muschio-logo.png", type: "image/png", disposition: "inline", content_id: "muschio-logo" }]
                      : []),
                    ...(attachments || []).map((att) => ({
                      content: att.content.toString("base64"),
                      filename: sanitizeHeader(att.filename),
                      type: att.contentType,
                      disposition: att.disposition || "attachment",
                      ...(att.contentId ? { content_id: att.contentId } : {}),
                    })),
                  ],
                }
              : {}),
            content: [
              { type: "text/plain", value: plainText },
              { type: "text/html", value: deliveryHtml },
            ],
          }),
        });

        if (!res.ok) {
          const errText = await res.text();
          console.error("[EmailService:SendGrid] API Error:", errText);
          return { success: false, simulated: false, provider: "sendgrid", error: errText };
        }

        const sgMessageId = res.headers.get("x-message-id") || `sg-${Date.now()}`;
        return { success: true, simulated: false, provider: "sendgrid", id: sgMessageId };
      } catch (err: any) {
        console.error("[EmailService:SendGrid] Delivery Exception:", err);
        return { success: false, simulated: false, provider: "sendgrid", error: err.message };
      }
    }

    // 2. Custom SMTP (Nodemailer: Gmail, Zoho, Microsoft 365, AWS SES)
    if (smtpConfig) {
      try {
        const transporter = this.getTransporter(smtpConfig);
        const info = await transporter.sendMail({
          from: fromAddress,
          replyTo: replyToAddress,
          to: toAddresses.join(", "),
          subject: safeSubject,
          text: plainText,
          html: deliveryHtml,
          ...(logo || (attachments && attachments.length > 0)
            ? {
                attachments: [
                  ...(logo
                    ? [{ filename: "muschio-logo.png", content: logo, contentType: "image/png", contentDisposition: "inline" as const, cid: "muschio-logo" }]
                    : []),
                  ...(attachments || []).map((att) => ({
                    filename: sanitizeHeader(att.filename),
                    content: att.content,
                    contentType: att.contentType,
                    contentDisposition: (att.disposition || "attachment") as "attachment" | "inline",
                    ...(att.contentId ? { cid: att.contentId } : {}),
                  })),
                ],
              }
            : {}),
          headers: mergedHeaders,
        });

        return { success: true, simulated: false, provider: "smtp", id: info.messageId };
      } catch (err: any) {
        console.error("[EmailService:SMTP] Delivery Exception:", err);
        return { success: false, simulated: false, provider: "smtp", error: err.message };
      }
    }

    // 3. Graceful Simulation Mode (Local dev / unconfigured environments)
    console.log(`\n---------------------------------------------------------`);
    console.log(`[Muschio Email Service (SIMULATION MODE)]`);
    console.log(`From:    ${fromAddress}`);
    console.log(`To:      ${toAddresses.join(", ")}`);
    console.log(`Subject: ${subject}`);
    console.log(`Notice:  No live email credentials detected (SendGrid or SMTP).`);
    console.log(`---------------------------------------------------------\n`);

    return {
      success: true,
      simulated: true,
      provider: "none",
      message: "Simulation mode: Set SENDGRID_API_KEY or SMTP credentials to send live emails.",
      id: `sim-${Date.now()}`,
    };
  }

  private static paymentStatusLabel(status: unknown): string | undefined {
    if (!status) return undefined;
    const labels: Record<string, string> = { CAPTURED: "Paid", INITIATED: "Pending", AUTHORIZED: "Authorised", FAILED: "Failed", REFUNDED: "Refunded", PARTIALLY_REFUNDED: "Partially refunded" };
    return labels[String(status)] || String(status).replace(/_/g, " ");
  }

  private static money(value: unknown, currency = "AED"): string {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    return `${Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
  }

  private static renderItems(items: any[], currency: string): string {
    if (!items?.length) return "";
    const e = this.escapeHtml;
    return `<table width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 24px;table-layout:fixed;">
      <thead><tr><th scope="col" style="padding:12px 0;text-align:left;border-bottom:1px solid #dedede;font-size:13px;color:#666;">Items</th><th scope="col" style="width:34%;padding:12px 0;text-align:right;border-bottom:1px solid #dedede;font-size:13px;color:#666;">Amount</th></tr></thead><tbody>${items.map((item: any) => {
      const ip = computeOrderItemPricing(item);
      const origHtml = ip.isDiscounted && ip.originalTotalPrice
        ? `<p style="margin:0 0 2px;font-size:12px;color:#737373;text-decoration:line-through;">${e(formatOrderMoney(ip.originalTotalPrice, currency))}</p>`
        : "";
      return `<tr>
      <td style="padding:16px 12px 16px 0;border-bottom:1px solid #ededed;vertical-align:top;overflow-wrap:anywhere;">
      ${item.brandName ? `<p style="margin:0 0 4px;font-size:12px;color:#666;">${e(item.brandName)}</p>` : ""}
      <p style="margin:0;font-size:15px;line-height:1.5;font-weight:600;color:#171717;">${e(item.productNameEn || item.nameEn || "Item")}</p>
      <p style="margin:5px 0 0;font-size:13px;line-height:1.5;color:#666;">${e(item.sizeLabel || item.sizeLabelEn || "")} · Qty ${e(ip.quantity)}</p></td>
      <td style="padding:16px 0;text-align:right;vertical-align:top;border-bottom:1px solid #ededed;font-size:14px;line-height:1.5;overflow-wrap:anywhere;">${origHtml}${e(formatOrderMoney(ip.totalPrice, currency))}</td></tr>`;
    }).join("")}</tbody></table>`;
  }

  public static async sendOrderConfirmation(order: any) {
    const recipient = order.guestEmail || order.customer?.email || order.shippingAddress?.email;
    if (!recipient) return { success: false, error: "No recipient email" };
    const pricing = computeOrderPricingSummary(order);
    const currency = pricing.currency;
    const name = order.shippingAddress?.fullName || order.customer?.name || "there";
    const address = order.shippingAddress || {};
    const deliveryAddress = [address.fullName, address.addressLine1, address.addressLine2,
      address.city, address.emirateState, address.countryCode, address.phone].filter(Boolean).join("\n");
    const totals: Array<[string, unknown]> = [
      ["Subtotal", this.money(pricing.subtotal, currency)],
    ];
    if (pricing.hasDiscount) {
      if (pricing.discounts.length > 1) {
        for (const d of pricing.discounts) {
          if (d.amountMinor > 0) {
            totals.push([
              formatOrderDiscountLabel(
                {
                  discountCode: d.code,
                  discountLabelEn: d.labelEn,
                  discountLabelAr: d.labelAr,
                  discountType: d.type,
                },
                "en",
              ),
              `-${this.money(d.amount, currency)}`,
            ]);
          }
        }
      } else {
        totals.push([
          formatOrderDiscountLabel(pricing, "en"),
          `-${this.money(pricing.discount, currency)}`,
        ]);
      }
    }
    totals.push([
      "Shipping",
      pricing.isFreeShipping ? "Free" : this.money(pricing.shipping, currency),
    ]);
    if (pricing.hasCodFee) {
      totals.push(["COD Service Fee", this.money(pricing.codFee, currency)]);
    }
    totals.push([formatOrderVatLabel(pricing, "en"), this.money(pricing.tax, currency)]);
    totals.push([
      pricing.isPaid ? "Total Paid" : pricing.isCod ? "Due on Delivery" : "Total",
      this.money(pricing.total, currency),
    ]);
    const trackUrl = order.trackingUrl || order.confirmationUrl || `${emailSiteUrl()}/en/track?order=${encodeURIComponent(order.orderNumber || "")}`;
    const html = this.renderBrandedEmail({ title: "Thanks for your order", category: "Order confirmation",
      preview: `We received your order ${order.orderNumber || ""}.`, bodyHtml:
      emailParagraph(`Hi ${name},\nThanks for shopping with Muschio. We’ve received your order and will keep you updated.`)
      + emailDetails([["Order number", order.orderNumber], ["Payment status", this.paymentStatusLabel(order.paymentStatus || order.payments?.[0]?.status)]])
      + this.renderItems(order.items || [], currency) + emailDetails(totals)
      + (deliveryAddress ? `<h2 style="margin:28px 0 12px;font-size:18px;">Shipping address</h2>${emailParagraph(deliveryAddress)}` : "")
      + emailButton("View your order", trackUrl)
      + emailParagraph("If you need help with an item after delivery, contact us or submit a request under the current return policy."),
    });
    return this.sendEmail({ to: recipient, subject: `Your Muschio order confirmation: ${order.orderNumber || "Order"}`, html });
  }

  public static async sendAdminOrderAlert(order: any) {
    const currency = order.currency || "AED";
    const name = order.shippingAddress?.fullName || order.customer?.name || "Customer";
    const address = order.shippingAddress || {};
    const html = this.renderBrandedEmail({ title: "New order", category: "Admin notification", audience: "admin", preview: `Order ${order.orderNumber || ""} needs review.`, bodyHtml:
      emailParagraph("A new order is ready for review. Check the payment and order status before preparing it.")
      + emailDetails([["Order number", order.orderNumber], ["Customer", name], ["Email", order.guestEmail || order.customer?.email],
        ["Phone", address.phone], ["Destination", [address.city, address.emirateState, address.countryCode].filter(Boolean).join(", ")],
        ["Total", this.money(order.totalAmount, currency)], ["Order status", order.status], ["Payment status", this.paymentStatusLabel(order.paymentStatus || order.payments?.[0]?.status)]])
      + this.renderItems(order.items || [], currency) + emailButton("View in Admin", `${emailSiteUrl()}/admin`),
    });
    return this.sendEmail({ to: this.getAdminEmail(), subject: `[NEW ORDER] ${order.orderNumber || "Order"} — ${this.money(order.totalAmount, currency)} (${name})`, html });
  }

  public static async sendOrderCancellation(order: any, reason?: string) {
    const recipient = order.guestEmail || order.customer?.email || order.shippingAddress?.email;
    const name = order.shippingAddress?.fullName || order.customer?.name || "there";
    if (recipient) await this.sendEmail({ to: recipient, subject: `Order cancelled: ${order.orderNumber || "Order"} — Muschio`, html:
      this.renderBrandedEmail({ title: "Your order has been cancelled", category: "Order update", bodyHtml:
        emailParagraph(`Hi ${name},\nYour order has been cancelled. Any refund or payment update will be confirmed separately.`)
        + emailDetails([["Order number", order.orderNumber], ["Reason", reason]])
        + emailParagraph("If you have questions about this cancellation, reply to this email.") }) });
    return this.sendEmail({ to: this.getAdminEmail(), subject: `[ORDER CANCELLED] ${order.orderNumber || "Order"} — Review required`, html:
      this.renderBrandedEmail({ title: "Order cancelled", category: "Admin notification", audience: "admin", bodyHtml:
        emailDetails([["Order number", order.orderNumber], ["Customer", name], ["Reason", reason || "No reason provided"]])
        + emailParagraph("Review the order, stop any pending fulfilment, and check inventory and payment actions in Admin.")
        + emailButton("View in Admin", `${emailSiteUrl()}/admin`) }) });
  }

  public static async sendEnquiryAcknowledgement(enquiry: { enquiryId?: string; name: string; email: string; subject?: string }) {
    return this.sendEmail({ to: enquiry.email, subject: "We received your message — Muschio", html:
      this.renderBrandedEmail({ title: "We received your message", category: "Customer support", bodyHtml:
        emailParagraph(`Hi ${enquiry.name || "there"},\nThanks for getting in touch. Our team will review your message and reply by email.`)
        + emailDetails([["Reference", enquiry.enquiryId], ["Subject", enquiry.subject || "Your enquiry"]])
        + emailParagraph("You can reply to this email if you need to add anything to your request.") }) });
  }

  public static async sendEnquiryNotification(enquiry: { name: string; email: string; phone?: string; subject?: string; message: string; fragranceInterest?: string }) {
    return this.sendEmail({ to: this.getAdminEmail(), replyTo: enquiry.email,
      subject: `[CONTACT ENQUIRY] ${enquiry.name}: ${enquiry.subject || "Customer enquiry"}`, html:
      this.renderBrandedEmail({ title: "New contact enquiry", category: "Admin notification", audience: "admin", bodyHtml:
        emailDetails([["Customer", enquiry.name], ["Email", enquiry.email], ["Phone", enquiry.phone],
          ["Subject", enquiry.subject || "Customer enquiry"], ["Fragrance interest", enquiry.fragranceInterest]])
        + `<h2 style="margin:24px 0 12px;font-size:18px;">Message</h2>${emailParagraph(enquiry.message)}`
        + emailButton("Open enquiries in Admin", `${emailSiteUrl()}/admin`)
        + emailParagraph("Reply to this email to respond directly to the customer.") }) });
  }

  public static async sendReturnRequestConfirmation(returnRequest: any, order?: any) {
    const recipient = returnRequest.customer?.email || order?.guestEmail || order?.shippingAddress?.email;
    if (!recipient) return { success: false, error: "No recipient email found for return request" };
    const items = (returnRequest.items || []).map((item: any) => `${item.orderItem?.productNameEn || "Item"} · ${item.orderItem?.sizeLabel || ""} · Qty ${item.quantity ?? 1}`).join("\n");
    return this.sendEmail({ to: recipient, subject: `Return request received: ${returnRequest.returnNumber || "Return"}`, html:
      this.renderBrandedEmail({ title: "We received your return request", category: "Returns", bodyHtml:
        emailParagraph("Our team will review your request. We’ll confirm the decision and any next steps separately.")
        + emailDetails([["Return number", returnRequest.returnNumber], ["Order number", order?.orderNumber],
          ["Requested resolution", returnRequest.requestedAction === "STORE_CREDIT" ? "Store credit" : "Refund to original payment method"], ["Items", items]])
        + emailParagraph("Keep the items and packaging safe while your request is reviewed under the current return policy.")
        + emailButton("View your orders", `${emailSiteUrl()}/en/track`) }) });
  }

  public static async sendReturnStatusUpdate(returnRequest: any, newStatus: string, carrier?: string, trackingNumber?: string) {
    const recipient = returnRequest.customer?.email || returnRequest.order?.guestEmail || returnRequest.order?.shippingAddress?.email;
    if (!recipient) return { success: false, error: "No recipient email" };
    const statuses: Record<string, [string, string]> = {
      APPROVED: ["Return approved", "Your return request has been approved. We’ll share the next steps with you."],
      COLLECTION_SCHEDULED: ["Collection scheduled", "Collection has been scheduled for your return."],
      IN_TRANSIT: ["Return in transit", "Your return is on its way to us."],
      RECEIVED: ["Return received", "We’ve received your return. Our team will review it."],
      INSPECTED: ["Return inspection complete", "Your return inspection is complete. Check your order for the decision and next steps."],
      COMPLETED: ["Return completed", "Your return request has been completed. Any refund or store credit is confirmed separately."],
      REJECTED: ["Return not approved", "Your return request was not approved. Contact us if you have questions about the decision."],
    };
    const [title, description] = statuses[newStatus] || ["Return update", "The status of your return has changed."];
    return this.sendEmail({ to: recipient, subject: `Return ${returnRequest.returnNumber || "update"}: ${title}`, html:
      this.renderBrandedEmail({ title, category: "Returns", bodyHtml: emailParagraph(description)
        + emailDetails([["Return number", returnRequest.returnNumber], ["Carrier", carrier], ["Tracking number", trackingNumber]])
        + emailButton("View your orders", `${emailSiteUrl()}/en/track`) }) });
  }

  public static async sendRefundConfirmation(returnRequest: any, refundResult: any) {
    const recipient = returnRequest.customer?.email || returnRequest.order?.guestEmail || returnRequest.order?.shippingAddress?.email;
    if (!recipient) return { success: false, error: "No recipient email" };
    const currency = returnRequest.order?.currency || "AED";
    const amount = this.money(refundResult.refundAmount ?? returnRequest.refundAmount, currency);
    const isCredit = refundResult.action === "STORE_CREDIT" || Boolean(refundResult.voucherCode);
    const title = isCredit ? "Your store credit is ready" : "Your refund has been processed";
    return this.sendEmail({ to: recipient, subject: isCredit ? `Store Credit Voucher: ${amount} — Muschio` : `Refund Processed: ${amount} — Muschio`, html:
      this.renderBrandedEmail({ title, category: "Refund update", bodyHtml:
        emailParagraph(isCredit ? "Your store credit has been issued. Use the code below at checkout." : "Your refund has been processed. The time it takes to appear depends on your payment provider.")
        + emailDetails([["Return number", returnRequest.returnNumber], ["Amount", amount],
          ["Store credit code", refundResult.voucherCode], ["Expires", refundResult.expiresAt || refundResult.voucherExpiresAt],
          ["Payment reference", refundResult.reference || refundResult.transactionId]])
        + (isCredit ? emailButton("Shop fragrances", `${emailSiteUrl()}/en/shop`) : emailParagraph("Reply to this email if you have any questions about your refund.")) }) });
  }
}
