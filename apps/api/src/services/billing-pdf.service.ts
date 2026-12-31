import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import ArabicReshaper from "arabic-reshaper";
import {
  formatOrderDiscountLabel,
  formatOrderVatLabel,
  type BillingDocumentSnapshot,
} from "@muschio/types";

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

let cachedFontPaths: {
  latinRegular: string;
  latinBold: string;
  arabicRegular: string;
  arabicBold: string;
} | null = null;

let cachedLogoPath: string | null | undefined = undefined;

function resolveLogoPath(): string | null {
  if (cachedLogoPath !== undefined) return cachedLogoPath;
  const candidates = [
    path.resolve(__dirname, "../../assets/brand/muschio-wordmark.png"),
    path.resolve(process.cwd(), "assets/brand/muschio-wordmark.png"),
    path.resolve(process.cwd(), "apps/api/assets/brand/muschio-wordmark.png"),
    path.resolve(process.cwd(), "apps/storefront/public/brand/muschio-wordmark.png"),
    path.resolve(process.cwd(), "../storefront/public/brand/muschio-wordmark.png"),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      cachedLogoPath = file;
      return cachedLogoPath;
    }
  }
  cachedLogoPath = null;
  return null;
}

function resolveFontPaths() {
  if (cachedFontPaths) return cachedFontPaths;
  const candidates = [
    path.resolve(__dirname, "../../assets/fonts"),
    path.resolve(process.cwd(), "assets/fonts"),
    path.resolve(process.cwd(), "apps/api/assets/fonts"),
    path.resolve(process.cwd(), "../api/assets/fonts"),
  ];
  for (const dir of candidates) {
    const lr = path.join(dir, "NotoSans-Regular.ttf");
    const lb = path.join(dir, "NotoSans-Bold.ttf");
    const ar = path.join(dir, "NotoSansArabic-Regular.ttf");
    const ab = path.join(dir, "NotoSansArabic-Bold.ttf");
    if (fs.existsSync(lr) && fs.existsSync(lb) && fs.existsSync(ar) && fs.existsSync(ab)) {
      cachedFontPaths = { latinRegular: lr, latinBold: lb, arabicRegular: ar, arabicBold: ab };
      return cachedFontPaths;
    }
  }
  throw new Error(
    "Billing PDF fonts missing. Expected NotoSans-{Regular,Bold}.ttf and NotoSansArabic-{Regular,Bold}.ttf in apps/api/assets/fonts.",
  );
}

/**
 * Reshapes Arabic glyphs and applies Unicode Bidirectional Algorithm for PDFKit visual output
 * while keeping text selectable and clean.
 */
export function shapePdfText(input: string, _isRtlLine = false): string {
  const raw = String(input ?? "");
  if (!raw || !ARABIC_CHAR_RE.test(raw)) return raw;
  try {
    return ArabicReshaper.convertArabic(raw);
  } catch {
    return raw;
  }
}

interface TextRun {
  text: string;
  isArabic: boolean;
}

/**
 * Splits a string into script runs so Arabic glyphs use NotoSansArabic and
 * Latin/digits/punctuation use NotoSans — eliminating missing-glyph tofu boxes.
 */
function splitScriptRuns(input: string): TextRun[] {
  const runs: TextRun[] = [];
  let current = "";
  let currentIsAr: boolean | null = null;

  for (const ch of Array.from(input)) {
    const chIsAr = ARABIC_CHAR_RE.test(ch);
    const isNeutralSpace = ch === " ";
    const effectiveAr: boolean = isNeutralSpace && currentIsAr !== null ? currentIsAr : chIsAr;

    if (currentIsAr === null) {
      currentIsAr = effectiveAr;
      current = ch;
    } else if (effectiveAr === currentIsAr) {
      current += ch;
    } else {
      runs.push({ text: current, isArabic: currentIsAr });
      currentIsAr = effectiveAr;
      current = ch;
    }
  }
  if (current) {
    runs.push({ text: current, isArabic: Boolean(currentIsAr) });
  }
  return runs;
}

function docTitle(snapshot: BillingDocumentSnapshot): string {
  const isAr = snapshot.locale === "ar";
  switch (snapshot.documentType) {
    case "TAX_INVOICE":
      return isAr ? "فاتورة ضريبية" : "TAX INVOICE";
    case "PAYMENT_RECEIPT":
      return isAr ? "إيصال دفع" : "PAYMENT RECEIPT";
    case "CREDIT_NOTE":
      return snapshot.isTaxCompliantInvoice
        ? isAr
          ? "إشعار دائن ضريبي"
          : "TAX CREDIT NOTE"
        : isAr
          ? "إشعار دائن"
          : "CREDIT NOTE";
    case "ORDER_INVOICE":
    default:
      return isAr ? "فاتورة طلب" : "ORDER INVOICE";
  }
}

function fmtMoney(amount: string | number, currency: string): string {
  const n = Number(amount ?? 0);
  return `${Number.isFinite(n) ? n.toFixed(2) : "0.00"} ${currency}`;
}

function fmtDate(iso: string | null | undefined, locale: "en" | "ar"): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString(locale === "ar" ? "ar-AE" : "en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    timeZone: "Asia/Dubai",
  });
}

function sanitizePdfSingleLine(value: unknown): string {
  return String(value ?? "").replace(/[\r\n\t]+/g, " ").trim();
}

export async function renderBillingDocumentPdf(
  snapshot: BillingDocumentSnapshot,
): Promise<{ buffer: Buffer; sha256: string }> {
  const fonts = resolveFontPaths();
  const isAr = snapshot.locale === "ar";
  const cur = snapshot.currency || "AED";

  const { default: PDFDocument } = await import("pdfkit");
  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    bufferPages: true,
    info: {
      Title: `${snapshot.documentNumber} — ${snapshot.orderNumber}`,
      Author: snapshot.merchant.legalEntityNameEn || "Muschio",
      Subject: `${snapshot.documentType} for Order ${snapshot.orderNumber}`,
      Creator: "Muschio Billing Engine",
    },
  });

  doc.registerFont("Latin", fonts.latinRegular);
  doc.registerFont("LatinBold", fonts.latinBold);
  doc.registerFont("Arabic", fonts.arabicRegular);
  doc.registerFont("ArabicBold", fonts.arabicBold);

  const chunks: Buffer[] = [];
  const pdfPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const drawText = (
    raw: string,
    x: number,
    y: number,
    opts: {
      width?: number;
      align?: "left" | "center" | "right";
      size?: number;
      color?: string;
      bold?: boolean;
      rtl?: boolean;
    } = {},
  ) => {
    const clean = sanitizePdfSingleLine(raw);
    if (!clean) return;
    const fontSize = opts.size ?? 9;
    const color = opts.color ?? "#171717";
    const align = opts.align ?? (opts.rtl ? "right" : "left");

    // Fast path for pure Latin/numeric text
    if (!ARABIC_CHAR_RE.test(clean)) {
      doc
        .font(opts.bold ? "LatinBold" : "Latin")
        .fontSize(fontSize)
        .fillColor(color)
        .text(clean, x, y, {
          width: opts.width,
          align,
          lineBreak: false,
        });
      return;
    }

    // Mixed/Arabic path: split into Arabic vs Latin/digit runs, shape Arabic
    // using NotoSansArabic (fontkit handles glyph order within each run), and
    // order runs visually right-to-left when the line is RTL.
    const runs = splitScriptRuns(clean).map((r) => {
      const display = r.isArabic
        ? shapePdfText(
            r.text
              .split(" ")
              .reverse()
              .join(" "),
            true,
          )
        : r.text;
      const fontName = r.isArabic
        ? opts.bold
          ? "ArabicBold"
          : "Arabic"
        : opts.bold
          ? "LatinBold"
          : "Latin";
      doc.font(fontName).fontSize(fontSize);
      return { display, fontName, width: doc.widthOfString(display) };
    });

    const isRtlLine = opts.rtl ?? isAr;
    const visualRuns = isRtlLine ? [...runs].reverse() : runs;
    const totalWidth = visualRuns.reduce((sum, r) => sum + r.width, 0);
    const boxWidth = opts.width ?? totalWidth;

    let cursorX = x;
    if (align === "right") {
      cursorX = x + Math.max(0, boxWidth - totalWidth);
    } else if (align === "center") {
      cursorX = x + Math.max(0, (boxWidth - totalWidth) / 2);
    }

    for (const run of visualRuns) {
      doc
        .font(run.fontName)
        .fontSize(fontSize)
        .fillColor(color)
        .text(run.display, cursorX, y, { lineBreak: false });
      cursorX += run.width;
    }
  };

  const pageWidth = doc.page.width; // 595.28
  const pageHeight = doc.page.height; // 841.89
  const marginX = 44;
  const contentWidth = pageWidth - marginX * 2; // 507.28
  const bottomLimit = pageHeight - 64;

  // --- HEADER ---
  let y = 38;
  const merchantName = isAr
    ? snapshot.merchant.legalEntityNameAr || snapshot.merchant.legalEntityNameEn
    : snapshot.merchant.legalEntityNameEn;
  const logoPath = resolveLogoPath();

  // Official Muschio Wordmark + Title Row
  if (logoPath) {
    const logoWidth = 114;
    const logoX = isAr ? marginX + contentWidth - logoWidth : marginX;
    doc.image(logoPath, logoX, y, { width: logoWidth });
    drawText(merchantName, isAr ? marginX + contentWidth * 0.50 : marginX, y + 40, {
      width: contentWidth * 0.50,
      size: 8.5,
      bold: true,
      color: "#171717",
      align: isAr ? "right" : "left",
    });
    drawText(docTitle(snapshot), isAr ? marginX : marginX + contentWidth * 0.54, y + 10, {
      width: contentWidth * 0.46,
      size: 13,
      bold: true,
      color: "#171717",
      align: isAr ? "left" : "right",
    });
    y += isAr ? 56 : 53;
  } else {
    drawText(merchantName.toUpperCase(), isAr ? marginX + contentWidth * 0.50 : marginX, y, {
      width: contentWidth * 0.50,
      size: isAr ? 14 : 16,
      bold: true,
      color: "#171717",
      align: isAr ? "right" : "left",
    });
    drawText(docTitle(snapshot), isAr ? marginX : marginX + contentWidth * 0.54, y + 1, {
      width: contentWidth * 0.46,
      size: 13,
      bold: true,
      color: "#171717",
      align: isAr ? "left" : "right",
    });
    y += isAr ? 28 : 24;
  }
  // Subtle subtitle & merchant details
  const merchantLines = [
    snapshot.merchant.address,
    snapshot.merchant.email,
    snapshot.merchant.phone ? `${isAr ? "هاتف:" : "Tel:"} ${snapshot.merchant.phone}` : "",
    snapshot.merchant.trn ? `${isAr ? "الرقم الضريبي:" : "TRN:"} ${snapshot.merchant.trn}` : "",
  ].filter(Boolean);

  for (const line of merchantLines) {
    drawText(line, isAr ? marginX + contentWidth * 0.52 : marginX, y, {
      width: contentWidth * 0.48,
      size: 8,
      color: "#525252",
      align: isAr ? "right" : "left",
    });
    y += isAr ? 14 : 12;
  }

  // Document metadata box (opposite side from logo/merchant)
  let metaY = logoPath ? (isAr ? 76 : 72) : (isAr ? 70 : 66);
  const metaRows: Array<[string, string]> = [
    [isAr ? "رقم المستند" : "Document No.", snapshot.documentNumber],
    [isAr ? "رقم الطلب" : "Order No.", snapshot.orderNumber],
    [isAr ? "تاريخ الإصدار" : "Issue Date", fmtDate(snapshot.issuedAt, snapshot.locale)],
    [isAr ? "تاريخ الطلب" : "Order Date", fmtDate(snapshot.orderDate, snapshot.locale)],
    [isAr ? "حالة الدفع" : "Payment Status", snapshot.payment.status],
  ];
  if (snapshot.refund?.originalDocumentNumber) {
    metaRows.push([
      isAr ? "الفاتورة الأصلية" : "Original Invoice",
      snapshot.refund.originalDocumentNumber,
    ]);
  }
  for (const [label, value] of metaRows) {
    drawText(isAr ? `${value} :${label}` : `${label}: ${value}`, isAr ? marginX : marginX + contentWidth * 0.52, metaY, {
      width: contentWidth * 0.48,
      size: 8,
      color: "#262626",
      align: isAr ? "left" : "right",
      rtl: false,
    });
    metaY += isAr ? 14 : 12;
  }

  y = Math.max(y, metaY) + 10;

  const isCodOrder = String(snapshot.payment.method || "").toUpperCase() === "CASH_ON_DELIVERY";
  const isUnpaidSummary =
    snapshot.documentType !== "PAYMENT_RECEIPT" &&
    snapshot.documentType !== "CREDIT_NOTE" &&
    String(snapshot.payment.status || "").toUpperCase() !== "CAPTURED";

  // Non-tax / payment-status disclosure banner
  if (isUnpaidSummary) {
    doc.rect(marginX, y, contentWidth, 24).fillAndStroke("#fffbeb", "#fcd34d");
    const notice = isCodOrder
      ? isAr
        ? "ملخص / فاتورة طلب (الدفع عند الاستلام) — لم يتم سداد المبلغ بعد. يصدر إيصال الدفع بعد تأكيد التحصيل."
        : "Order Summary / Unpaid COD Invoice — Amount due on delivery. Paid receipt issued after payment is confirmed."
      : isAr
        ? "ملخص / فاتورة طلب (بانتظار الدفع) — يصدر إيصال الدفع بعد تأكيد السداد."
        : "Order Summary / Payment Pending — Paid receipt will be issued once payment is confirmed.";
    drawText(notice, marginX + 10, y + 7, {
      width: contentWidth - 20,
      size: 7.5,
      color: "#92400e",
      align: isAr ? "right" : "left",
      rtl: isAr,
    });
    y += 32;
  } else if (
    !snapshot.isTaxCompliantInvoice &&
    (snapshot.documentType === "ORDER_INVOICE" || snapshot.documentType === "CREDIT_NOTE")
  ) {
    doc.rect(marginX, y, contentWidth, 24).fillAndStroke("#fafaf9", "#e5e5e5");
    const notice = isAr
      ? "مستند طلب غير ضريبي — لم يتم تسجيل رقم ضريبي (TRN) للمتجر بعد."
      : "Non-tax commercial document — merchant VAT TRN is not configured. Do not use for VAT input recovery.";
    drawText(notice, marginX + 10, y + 7, {
      width: contentWidth - 20,
      size: 7.5,
      color: "#525252",
      align: isAr ? "right" : "left",
      rtl: isAr,
    });
    y += 32;
  }

  // Divider
  doc
    .moveTo(marginX, y)
    .lineTo(marginX + contentWidth, y)
    .strokeColor("#d4d4d4")
    .lineWidth(1)
    .stroke();
  y += 14;

  // --- CUSTOMER & PAYMENT SUMMARY BOXES ---
  const boxW = (contentWidth - 16) / 2;
  const custStartY = y;
  drawText(isAr ? "بيانات العميل" : "BILL TO / SHIP TO", marginX, custStartY, {
    width: boxW,
    size: 7.5,
    bold: true,
    color: "#737373",
    align: isAr ? "right" : "left",
  });
  let cy = custStartY + 13;
  const custLines = [
    snapshot.customer.name,
    snapshot.customer.email || "",
    snapshot.customer.phone || "",
    ...snapshot.customer.addressLines,
  ].filter(Boolean);
  for (const line of custLines) {
    drawText(line, marginX, cy, {
      width: boxW,
      size: 8.5,
      color: "#262626",
      align: isAr ? "right" : "left",
    });
    cy += 12;
  }

  const payX = marginX + boxW + 16;
  drawText(isAr ? "تفاصيل الدفع" : "PAYMENT DETAILS", payX, custStartY, {
    width: boxW,
    size: 7.5,
    bold: true,
    color: "#737373",
    align: isAr ? "right" : "left",
  });
  let py = custStartY + 13;
  const payLines: string[] = [
    `${isAr ? "الطريقة" : "Method"}: ${snapshot.payment.method || "—"}`,
    snapshot.payment.installmentsCount && snapshot.payment.installmentsCount > 1
      ? `${isAr ? "الأقساط" : "Installments"}: ${snapshot.payment.installmentsCount}`
      : "",
    snapshot.payment.cardBrand || snapshot.payment.cardLast4
      ? `${isAr ? "البطاقة" : "Card"}: ${snapshot.payment.cardBrand || ""} ${snapshot.payment.cardLast4 ? `•••• ${snapshot.payment.cardLast4}` : ""}`.trim()
      : "",
    snapshot.payment.gatewayReference
      ? `${isAr ? "المرجع" : "Reference"}: ${snapshot.payment.gatewayReference}`
      : "",
    snapshot.payment.paidAt
      ? `${isAr ? "تاريخ الدفع" : "Paid At"}: ${fmtDate(snapshot.payment.paidAt, snapshot.locale)}`
      : "",
  ].filter(Boolean);
  if (snapshot.refund) {
    if (snapshot.refund.reference) {
      payLines.push(`${isAr ? "مرجع الاسترداد" : "Refund Ref"}: ${snapshot.refund.reference}`);
    }
    if (snapshot.refund.voucherCode) {
      payLines.push(`${isAr ? "رمز الرصيد" : "Store Credit"}: ${snapshot.refund.voucherCode}`);
    }
    if (snapshot.refund.reason) {
      payLines.push(`${isAr ? "السبب" : "Reason"}: ${snapshot.refund.reason}`);
    }
  }
  for (const line of payLines) {
    drawText(line, payX, py, {
      width: boxW,
      size: 8.5,
      color: "#262626",
      align: isAr ? "right" : "left",
    });
    py += 12;
  }

  y = Math.max(cy, py) + 16;

  // --- LINE ITEMS TABLE ---
  const cw0 = contentWidth * 0.44;
  const cw1 = contentWidth * 0.14;
  const cw2 = contentWidth * 0.08;
  const cw3 = contentWidth * 0.16;
  const cw4 = contentWidth * 0.18;
  const cx0 = marginX;
  const cx1 = marginX + cw0;
  const cx2 = cx1 + cw1;
  const cx3 = cx2 + cw2;
  const cx4 = cx3 + cw3;

  const drawTableHeader = (topY: number) => {
    doc.rect(marginX, topY, contentWidth, 22).fill("#f5f5f4");
    const hy = topY + 6;
    drawText(isAr ? "المنتج" : "ITEM", cx0 + 6, hy, { width: cw0 - 8, size: 7.5, bold: true, color: "#404040" });
    drawText(isAr ? "الرمز" : "SKU", cx1 + 4, hy, { width: cw1 - 6, size: 7.5, bold: true, color: "#404040" });
    drawText(isAr ? "الكمية" : "QTY", cx2, hy, { width: cw2, size: 7.5, bold: true, color: "#404040", align: "center" });
    drawText(isAr ? "السعر" : "UNIT PRICE", cx3, hy, { width: cw3 - 4, size: 7.5, bold: true, color: "#404040", align: "right" });
    drawText(isAr ? "الإجمالي" : "TOTAL", cx4, hy, { width: cw4 - 6, size: 7.5, bold: true, color: "#404040", align: "right" });
    return topY + 22;
  };

  y = drawTableHeader(y);

  for (let idx = 0; idx < snapshot.items.length; idx++) {
    const item = snapshot.items[idx]!;
    const rowHeight = isAr ? 36 : 32;
    if (y + rowHeight > bottomLimit) {
      doc.addPage();
      y = 44;
      drawText(`${snapshot.documentNumber} — ${snapshot.orderNumber} (${isAr ? "يتبع" : "continued"})`, marginX, y, {
        width: contentWidth,
        size: 8,
        color: "#737373",
      });
      y += 16;
      y = drawTableHeader(y);
    }

    if (idx % 2 === 1) {
      doc.rect(marginX, y, contentWidth, rowHeight).fill("#fcfcfb");
    }

    const name = isAr ? item.productNameAr || item.productNameEn : item.productNameEn;
    const sub = [item.brandName, item.sizeLabel].filter(Boolean).join(" · ");
    drawText(name, cx0 + 6, y + 5, { width: cw0 - 10, size: 8.5, bold: true, color: "#171717" });
    if (sub) {
      drawText(sub, cx0 + 6, y + (isAr ? 20 : 17), { width: cw0 - 10, size: 7.2, color: "#737373" });
    }
    drawText(item.sku || "—", cx1 + 4, y + 10, { width: cw1 - 6, size: 7.5, color: "#525252" });
    drawText(String(item.quantity), cx2, y + 10, { width: cw2, size: 8.5, color: "#171717", align: "center" });
    const hasItemDiscount =
      item.originalUnitPrice != null &&
      Number(item.originalUnitPrice) > Number(item.unitPrice);
    if (hasItemDiscount) {
      const origText = fmtMoney(item.originalUnitPrice!, cur);
      drawText(origText, cx3, y + 5, { width: cw3 - 4, size: 7, color: "#737373", align: "right" });
      doc.font("Latin").fontSize(7);
      const origW = doc.widthOfString(origText);
      const strikeXEnd = cx3 + cw3 - 4;
      const strikeXStart = strikeXEnd - origW;
      doc
        .moveTo(strikeXStart, y + 8.5)
        .lineTo(strikeXEnd, y + 8.5)
        .strokeColor("#737373")
        .lineWidth(0.5)
        .stroke();
      drawText(fmtMoney(item.unitPrice, cur), cx3, y + 15, { width: cw3 - 4, size: 8, bold: true, color: "#171717", align: "right" });
    } else {
      drawText(fmtMoney(item.unitPrice, cur), cx3, y + 10, { width: cw3 - 4, size: 8, color: "#262626", align: "right" });
    }
    drawText(fmtMoney(item.totalPrice, cur), cx4, y + 10, { width: cw4 - 6, size: 8.5, bold: true, color: "#171717", align: "right" });

    doc
      .moveTo(marginX, y + rowHeight)
      .lineTo(marginX + contentWidth, y + rowHeight)
      .strokeColor("#e5e5e5")
      .lineWidth(0.5)
      .stroke();
    y += rowHeight;
  }

  // --- TOTALS SECTION ---
  const summaryRows: Array<[string, string, boolean?]> = [
    [isAr ? "المجموع الفرعي" : "Subtotal", fmtMoney(snapshot.totals.subtotal, cur)],
  ];
  if (Number(snapshot.totals.discount) > 0) {
    const appliedList = Array.isArray(snapshot.totals.appliedDiscounts)
      ? snapshot.totals.appliedDiscounts.filter((d) => Number(d.amount) > 0)
      : [];
    if (appliedList.length > 1) {
      for (const d of appliedList) {
        const entryLabel = formatOrderDiscountLabel(
          {
            discountCode: d.code ?? null,
            discountLabelEn: d.labelEn ?? null,
            discountLabelAr: d.labelAr ?? null,
            discountType: d.type ?? null,
          },
          snapshot.locale,
        );
        summaryRows.push([entryLabel, `-${fmtMoney(d.amount, cur)}`]);
      }
    } else {
      const discLabel = formatOrderDiscountLabel(
        {
          discountCode: snapshot.totals.discountCode ?? null,
          discountLabelEn: snapshot.totals.discountLabelEn ?? null,
          discountLabelAr: snapshot.totals.discountLabelAr ?? null,
          discountType: snapshot.totals.discountType ?? null,
        },
        snapshot.locale,
      );
      summaryRows.push([discLabel, `-${fmtMoney(snapshot.totals.discount, cur)}`]);
    }
  }
  summaryRows.push([
    isAr ? "الشحن" : "Shipping",
    Number(snapshot.totals.shipping) === 0
      ? isAr
        ? "مجاني"
        : "Free"
      : fmtMoney(snapshot.totals.shipping, cur),
  ]);
  if (Number(snapshot.totals.codFee) > 0) {
    summaryRows.push([
      isAr ? "رسوم الدفع عند الاستلام" : "COD Service Fee",
      fmtMoney(snapshot.totals.codFee, cur),
    ]);
  }
  summaryRows.push([
    formatOrderVatLabel(
      {
        taxRatePercent: snapshot.totals.taxRatePercent,
        taxInclusive: snapshot.totals.taxInclusive !== false,
      },
      snapshot.locale,
    ),
    fmtMoney(snapshot.totals.tax, cur),
  ]);
  const totalLabel =
    snapshot.documentType === "CREDIT_NOTE"
      ? isAr
        ? "إجمالي الرصيد الدائن"
        : "Total Credit"
      : snapshot.documentType === "PAYMENT_RECEIPT"
        ? isAr
          ? "إجمالي المبلغ المدفوع"
          : "Total Paid"
        : isUnpaidSummary && isCodOrder
          ? isAr
            ? "المستحق عند الاستلام"
            : "Due on Delivery"
          : isAr
            ? "المجموع الكلي"
            : "Grand Total";
  summaryRows.push([totalLabel, fmtMoney(snapshot.totals.total, cur), true]);

  const neededHeight = summaryRows.length * 18 + 36;
  if (y + neededHeight > bottomLimit) {
    doc.addPage();
    y = 48;
  } else {
    y += 18;
  }

  const sumW = 245;
  const sumX = marginX + contentWidth - sumW;
  for (const [label, value, isTotal] of summaryRows) {
    if (isTotal) {
      doc
        .moveTo(sumX, y)
        .lineTo(sumX + sumW, y)
        .strokeColor("#171717")
        .lineWidth(1.2)
        .stroke();
      y += 6;
    }
    drawText(label, sumX, y, {
      width: sumW * 0.56,
      size: isTotal ? 10 : 8.5,
      bold: Boolean(isTotal),
      color: isTotal ? "#171717" : "#525252",
      align: isAr ? "right" : "left",
    });
    drawText(value, sumX + sumW * 0.56, y, {
      width: sumW * 0.44,
      size: isTotal ? 10 : 8.5,
      bold: Boolean(isTotal),
      color: "#171717",
      align: "right",
    });
    y += isTotal ? 20 : 16;
  }

  if (snapshot.notes) {
    y += 10;
    drawText(snapshot.notes, marginX, y, {
      width: contentWidth,
      size: 7.5,
      color: "#737373",
      align: isAr ? "right" : "left",
    });
  }

  // --- FOOTERS ACROSS ALL PAGES ---
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const fy = pageHeight - 36;
    doc
      .moveTo(marginX, fy - 8)
      .lineTo(marginX + contentWidth, fy - 8)
      .strokeColor("#e5e5e5")
      .lineWidth(0.5)
      .stroke();
    drawText(
      `${snapshot.merchant.legalEntityNameEn} · ${snapshot.documentNumber}`,
      marginX,
      fy,
      { width: contentWidth * 0.7, size: 7, color: "#737373" },
    );
    drawText(
      `Page ${i + 1} of ${range.count}`,
      marginX + contentWidth * 0.7,
      fy,
      { width: contentWidth * 0.3, size: 7, color: "#737373", align: "right" },
    );
  }

  doc.end();
  const buffer = await pdfPromise;
  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");
  return { buffer, sha256 };
}
