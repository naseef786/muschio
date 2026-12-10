export function escapeEmailHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]!);
}

export function emailSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_STORE_URL
    || process.env.NEXT_PUBLIC_STOREFRONT_URL || process.env.STOREFRONT_URL || "https://www.muschio.ae";
  try { const url = new URL(raw); if (/^https?:$/.test(url.protocol)) return url.origin; } catch { /* Use the public store. */ }
  return "https://www.muschio.ae";
}

export function emailLogoUrl(): string { return `${emailSiteUrl()}/brand/muschio-wordmark.png`; }

export function emailUrl(value: string): string {
  try {
    const url = new URL(value, emailSiteUrl());
    return /^(https?:|mailto:|tel:)$/.test(url.protocol) ? url.href : `${emailSiteUrl()}/en/contact`;
  } catch { return `${emailSiteUrl()}/en/contact`; }
}

export function emailParagraph(text: unknown): string {
  return `<p style="margin:0 0 20px;font-size:16px;line-height:1.65;color:#404040;">${escapeEmailHtml(text).replace(/\r?\n/g, "<br />")}</p>`;
}

export function emailDetails(rows: Array<[string, unknown]>, locale: "en" | "ar" = "en"): string {
  const align = locale === "ar" ? "left" : "right";
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:8px 0 24px;table-layout:fixed;">${rows
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([label, value]) => `<tr><td style="width:40%;border-bottom:1px solid #e8e8e8;padding:12px 8px 12px 0;vertical-align:top;font-size:14px;line-height:1.6;color:#666;overflow-wrap:anywhere;">${escapeEmailHtml(label)}</td><td style="border-bottom:1px solid #e8e8e8;padding:12px 0;vertical-align:top;text-align:${align};font-size:15px;line-height:1.6;color:#171717;font-weight:600;overflow-wrap:anywhere;word-break:break-word;">${escapeEmailHtml(value).replace(/\r?\n/g, "<br />")}</td></tr>`).join("")}</table>`;
}

export function emailButton(label: string, url: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0;"><tr><td bgcolor="#171717" style="background:#171717;border-radius:8px;text-align:center;mso-padding-alt:14px 24px;"><a href="${escapeEmailHtml(emailUrl(url))}" style="display:inline-block;padding:14px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:20px;font-weight:600;color:#ffffff;text-decoration:none;border:1px solid #171717;border-radius:8px;">${escapeEmailHtml(label)}</a></td></tr></table>`;
}

export interface BrandedEmailOptions {
  title: string;
  bodyHtml: string;
  locale?: "en" | "ar";
  preview?: string;
  category?: string;
  replyTo?: string;
  footerHtml?: string;
  audience?: "customer" | "admin";
}

/** bodyHtml/footerHtml must be trusted markup with all external values escaped. */
export function renderBrandedEmail(options: BrandedEmailOptions): string {
  const isAr = options.locale === "ar", dir = isAr ? "rtl" : "ltr", align = isAr ? "right" : "left";
  const e = escapeEmailHtml;
  const contact = options.replyTo || "concierge@muschio.ae";
  const home = `${emailSiteUrl()}/${isAr ? "ar" : "en"}`;
  return `<!DOCTYPE html>
<html lang="${isAr ? "ar" : "en"}" dir="${dir}"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta name="color-scheme" content="light" /><meta name="supported-color-schemes" content="light" /><title>${e(options.title)}</title>
<style>body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table{mso-table-lspace:0;mso-table-rspace:0}img{border:0;outline:none;text-decoration:none}a{color:#171717} @media only screen and (max-width:600px){.email-outer{padding:16px 8px!important}.email-content{padding:24px 20px!important}.email-header{padding:24px 20px!important}.email-title{font-size:24px!important}}</style></head>
<body style="margin:0;padding:0;background-color:#f5f5f3;color:#171717;font-family:Arial,Helvetica,sans-serif;">
<div data-email-preheader style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">${e((options.preview || options.title).slice(0, 180))}</div>
<table data-muschio-email="v1" role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f5f5f3" dir="${dir}"><tr><td class="email-outer" align="center" style="padding:32px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e5e5e5;border-radius:12px;">
<tr><td class="email-header" bgcolor="#ffffff" style="padding:28px 32px;border-bottom:1px solid #ededed;background-color:#ffffff;text-align:${align};"><a href="${e(home)}" style="display:inline-block;text-decoration:none;"><img src="${e(emailLogoUrl())}" alt="Muschio" width="160" height="52" style="display:block;width:160px;max-width:100%;height:auto;color:#171717;font-size:24px;font-weight:bold;" /></a></td></tr>
<tr><td class="email-content" style="padding:32px;text-align:${align};overflow-wrap:anywhere;word-break:break-word;">
${options.category ? `<p style="margin:0 0 12px;font-size:13px;line-height:1.5;font-weight:600;color:#666;">${e(options.category)}</p>` : ""}
<h1 class="email-title" style="margin:0 0 24px;font-size:28px;line-height:1.25;font-weight:600;letter-spacing:-0.5px;color:#171717;">${e(options.title)}</h1>
${options.bodyHtml}
</td></tr>
<tr><td bgcolor="#fafafa" style="padding:24px 28px;border-top:1px solid #ededed;font-size:13px;line-height:1.7;color:#666;text-align:${align};">
${options.footerHtml || (options.audience === "admin"
  ? `<p style="margin:0 0 8px;">${isAr ? "إشعار لفريق موسكيو." : "A notification for the Muschio team."} <a href="${e(`${emailSiteUrl()}/admin`)}" style="color:#171717;text-decoration:underline;">${isAr ? "فتح لوحة الإدارة" : "Open Admin"}</a></p>`
  : `<p style="margin:0 0 8px;">${isAr ? "هل تحتاج إلى مساعدة؟ رُد على هذا البريد أو راسلنا على" : "Need help? Reply to this email or contact"} <a href="${e(emailUrl(`mailto:${contact}`))}" style="color:#171717;text-decoration:underline;">${e(contact)}</a></p>`)}
<p style="margin:12px 0 0;font-size:12px;color:#737373;">&copy; ${new Date().getFullYear()} Muschio &nbsp;&middot;&nbsp; <a href="${e(home)}" style="color:#737373;">muschio.ae</a></p>
</td></tr></table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
}
