// Local rendering only. Every send is intercepted; no SMTP, SendGrid or database writes.
// Run: pnpm --filter @muschio/api exec tsx ../../scripts/preview-emails.ts
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { EmailService, type SendEmailParams } from "../apps/api/src/services/email.service";
import { NotificationService, NOTIFICATION_MATRIX, type NotificationEventType } from "../apps/api/src/services/notification.service";
import { NewsletterService } from "../apps/api/src/services/newsletter.service";
import { escapeEmailHtml, emailLogoUrl } from "../apps/api/src/services/email-template";

async function main() {
  const directory = resolve(process.argv[2] || join(tmpdir(), "muschio-email-previews"));
  await mkdir(join(directory, "brand"), { recursive: true });
  await copyFile(new URL("../apps/storefront/public/brand/muschio-wordmark.png", import.meta.url), join(directory, "brand/muschio-wordmark.png"));
  const previews: Array<{ file: string; title: string }> = [];
  async function save(file: string, title: string, html: string) {
    previews.push({ file, title });
    await writeFile(join(directory, file), html.replaceAll(escapeEmailHtml(emailLogoUrl()), "/brand/muschio-wordmark.png"));
  }
  const original = EmailService.sendEmail;
  EmailService.sendEmail = async (params: SendEmailParams) => {
    await save(`email-${previews.length + 1}.html`, params.subject, params.html);
    return { success: true, simulated: true };
  };
  try {
    const order = { orderNumber: "MSC-DEMO-1001", guestEmail: "customer@example.test", status: "PAID", paymentStatus: "CAPTURED",
      totalAmount: 525, subtotal: 525, taxAmount: 25, shippingAmount: 0, currency: "AED",
      shippingAddress: { fullName: "Sara Ahmed", addressLine1: "12 Example Street", city: "Dubai", countryCode: "AE" },
      items: [{ brandName: "Amouage", productNameEn: "Guidance Eau de Parfum", sizeLabel: "100ml", quantity: 1, totalPrice: 525 }] };
    await EmailService.sendOrderConfirmation(order);
    await EmailService.sendAdminOrderAlert(order);
    await EmailService.sendOrderCancellation(order, "Requested by customer");
    await EmailService.sendEnquiryAcknowledgement({ enquiryId: "ENQ-DEMO-100", name: "Sara", email: order.guestEmail, subject: "Help choosing a fragrance" });
    await EmailService.sendEnquiryNotification({ name: "Sara Ahmed", email: order.guestEmail, subject: "Help choosing a fragrance", message: "Hello,\nI’m looking for a light everyday fragrance.\nWhat would you recommend?" });
    const returnRequest = { returnNumber: "RET-DEMO-100", customer: { email: order.guestEmail }, order, requestedAction: "STORE_CREDIT", items: [{ orderItem: order.items[0], quantity: 1 }] };
    await EmailService.sendReturnRequestConfirmation(returnRequest, order);
    await EmailService.sendReturnStatusUpdate(returnRequest, "COLLECTION_SCHEDULED", "Delivery partner", "TRK-DEMO-100");
    await EmailService.sendRefundConfirmation(returnRequest, { action: "REFUND", refundAmount: 525 });
    await EmailService.sendRefundConfirmation(returnRequest, { action: "STORE_CREDIT", refundAmount: 525, voucherCode: "CREDIT-DEMO-100" });
    for (const locale of ["en", "ar"] as const) await NewsletterService.sendWelcomeEmail({ id: "demo", email: order.guestEmail, locale,
      preferences: ["new_arrivals", "oud_rare"], source: "preview", status: "ACTIVE", subscribedAt: "2026-12-10", updatedAt: "2026-12-10" });
    for (const eventType of Object.keys(NOTIFICATION_MATRIX) as NotificationEventType[]) {
      const context = { orderNumber: order.orderNumber, conversationCode: "SUP-DEMO-100", amount: 525, currency: "AED", staffName: "Maya", messagePreview: "We can help you choose. Tell us which notes you enjoy.", otpCode: "123456", trackingNumber: "TRK-DEMO-100", returnNumber: "RET-DEMO-100" };
      const copy = NOTIFICATION_MATRIX[eventType].render(context);
      for (const locale of ["en", "ar"] as const) {
        const ar = locale === "ar";
        await save(`${eventType.toLowerCase()}-${locale}.html`, `${eventType} · ${locale}`, NotificationService.renderTransactionalHtml({
          locale, customerName: ar ? "سارة" : "Sara", orderNumber: eventType === "SUPPORT_HUMAN_REPLY" ? context.conversationCode : context.orderNumber,
          title: ar ? copy.titleAr : copy.titleEn, body: ar ? copy.bodyAr : copy.bodyEn, nextStep: ar ? copy.nextStepAr : copy.nextStepEn,
          stateBadge: ar ? copy.stateBadgeAr : copy.stateBadgeEn, ctaLabel: ar ? copy.ctaLabelAr : copy.ctaLabelEn,
          ctaUrl: `https://www.muschio.ae/${locale}/track`, otpCode: eventType === "GUEST_ORDER_ACCESS_VERIFICATION" ? "123456" : undefined,
          category: eventType === "SUPPORT_HUMAN_REPLY" ? ar ? "دعم العملاء" : "Customer support" : undefined,
          referenceLabel: eventType === "SUPPORT_HUMAN_REPLY" ? ar ? "مرجع الدعم" : "Support reference" : undefined,
        }));
      }
    }
    await writeFile(join(directory, "index.html"), `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Muschio email previews</title></head><body style="margin:0;padding:24px;font-family:Arial;background:#f5f5f3;"><h1>Muschio email previews</h1><p>Local fixtures. No messages sent.</p><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:24px;">${previews.map((preview) => `<section><h2 style="font-size:15px;"><a href="${preview.file}">${escapeEmailHtml(preview.title)}</a></h2><iframe title="${escapeEmailHtml(preview.title)}" src="${preview.file}" loading="lazy" style="width:100%;height:600px;border:1px solid #ddd;"></iframe></section>`).join("")}</div></body></html>`);
    console.log(`Rendered ${previews.length} email previews to ${directory}`);
  } finally { EmailService.sendEmail = original; }
}
void main();
