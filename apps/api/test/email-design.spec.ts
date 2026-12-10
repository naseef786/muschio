import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import nodemailer from "nodemailer";
import { EmailService } from "../src/services/email.service";
import { NOTIFICATION_MATRIX, NotificationService, type NotificationEventType } from "../src/services/notification.service";
import { emailButton, emailDetails, emailLogoUrl } from "../src/services/email-template";

const logo = readFileSync(new URL("../../storefront/public/brand/muschio-wordmark.png", import.meta.url));
const originalEnv = { ...process.env };
beforeEach(() => {
  vi.restoreAllMocks();
  process.env = { ...originalEnv };
  (EmailService as any).logoCache.clear();
  (EmailService as any).cachedTransporter = null;
  (EmailService as any).cachedTransporterConfig = null;
});
afterEach(() => { process.env = { ...originalEnv }; vi.unstubAllGlobals(); });

describe("one email design for every notification", () => {
  it.each(Object.keys(NOTIFICATION_MATRIX) as NotificationEventType[])("brands %s in English and Arabic", (eventType) => {
    const context = { orderNumber: "MSC-TEST-100", amount: 500, currency: "AED", conversationCode: "SUP-100", messagePreview: "Hello\nWe can help.", otpCode: "123456" };
    const copy = NOTIFICATION_MATRIX[eventType].render(context);
    for (const locale of ["en", "ar"] as const) {
      const ar = locale === "ar";
      const html = NotificationService.renderTransactionalHtml({ locale, orderNumber: context.orderNumber,
        customerName: '<img src=x onerror="bad()">', title: ar ? copy.titleAr : copy.titleEn,
        body: ar ? copy.bodyAr : copy.bodyEn, stateBadge: ar ? copy.stateBadgeAr : copy.stateBadgeEn,
        nextStep: ar ? copy.nextStepAr : copy.nextStepEn, ctaLabel: ar ? copy.ctaLabelAr : copy.ctaLabelEn,
        ctaUrl: "https://www.muschio.ae/en/track?order=MSC-TEST-100&access=test", otpCode: "123456",
      });
      expect(html).toContain('data-muschio-email="v1"');
      expect(html).toContain('/brand/muschio-wordmark.png');
      expect(html).toContain('alt="Muschio"');
      expect(html).toContain(`lang="${locale}" dir="${ar ? "rtl" : "ltr"}"`);
      expect(html).not.toContain('<img src=x');
      expect(html).not.toContain("Times New Roman");
      const plain = EmailService.stripHtmlToText(html);
      expect(plain).toContain("123456");
      expect(plain).toContain("MSC-TEST-100");
      expect(plain).toContain("access=test");
    }
  });
  it("escapes external fields and rejects unsafe action protocols", () => {
    expect(emailDetails([["Message", '<script>alert(1)</script>']])).not.toContain("<script>");
    expect(emailButton("Open", "javascript:alert(1)")).not.toContain("javascript:");
    expect(emailButton("<img>", "/en/track?order=1&access=token")).toContain("&amp;access=token");
  });
  it("renders stored zero tax and actual shipping without invented service promises", async () => {
    const send = vi.spyOn(EmailService, "sendEmail").mockResolvedValue({ success: true, simulated: true });
    await EmailService.sendOrderConfirmation({ guestEmail: "customer@example.test", orderNumber: "MSC-1", subtotal: 100,
      totalAmount: 125, shippingAmount: 25, taxAmount: 0, items: [] });
    const html = send.mock.calls[0][0].html;
    expect(html).toContain("25.00 AED");
    expect(html).toContain("0.00 AED");
    expect(html).not.toContain("Complimentary");
    expect(html).not.toContain("Same-Day");
    expect(html).not.toContain("Fashion Avenue");
  });
  it("sets contact reply-to to the customer while retaining the Muschio support footer", async () => {
    const send = vi.spyOn(EmailService, "sendEmail").mockResolvedValue({ success: true, simulated: true });
    await EmailService.sendEnquiryNotification({ name: "Customer", email: "customer@example.test", message: "First line\nSecond line" });
    expect(send.mock.calls[0][0].replyTo).toBe("customer@example.test");
    expect(send.mock.calls[0][0].html).toContain("First line<br />Second line");
    expect(send.mock.calls[0][0].html).toContain('alt="Muschio"');
  });
});

describe("logo delivery through both email providers", () => {
  beforeEach(() => {
    vi.spyOn(EmailService, "recipientAllowed").mockReturnValue(true);
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.SENDGRID_API_KEY;
  });
  it("embeds the app logo as a SendGrid inline attachment, including bare admin alerts", async () => {
    process.env.SENDGRID_API_KEY = "test-only-key";
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(logo, { headers: { "content-type": "image/png" } }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await EmailService.sendEmail({ to: "test@example.test", subject: "Admin alert", html: "<p>Review this order.</p>" })).success).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe(emailLogoUrl());
    const payload = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(payload.attachments[0]).toMatchObject({ disposition: "inline", content_id: "muschio-logo", type: "image/png", content: logo.toString("base64") });
    expect(payload.content.find((part: any) => part.type === "text/html").value).toContain('src="cid:muschio-logo"');
  });
  it("embeds the same image in SMTP messages", async () => {
    process.env.SMTP_HOST = "smtp.example.test";
    process.env.SMTP_USER = "test-user";
    process.env.SMTP_PASS = "test-password";
    const sendMail = vi.fn().mockResolvedValue({ messageId: "test-id" });
    vi.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail } as never);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(logo, { headers: { "content-type": "image/png" } })));
    await EmailService.sendEmail({ to: "test@example.test", subject: "Support reply", html: "<p>Your reply.</p>" });
    expect(sendMail.mock.calls[0][0].attachments[0]).toMatchObject({ cid: "muschio-logo", contentDisposition: "inline", content: logo });
    expect(sendMail.mock.calls[0][0].html).toContain('src="cid:muschio-logo"');
  }, 15000);
  it("retains the public logo URL if the asset cannot be downloaded", async () => {
    process.env.SENDGRID_API_KEY = "test-only-key";
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("missing", { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await EmailService.sendEmail({ to: "test@example.test", subject: "Test", html: "<p>Message.</p>" });
    expect(result.success).toBe(true);
    const payload = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(payload).not.toHaveProperty("attachments");
    expect(payload.content.find((part: any) => part.type === "text/html").value).toContain(emailLogoUrl());
  });
});
