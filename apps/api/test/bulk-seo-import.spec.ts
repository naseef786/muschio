import { describe, expect, it } from "vitest";
import * as XLSX from "../../admin/node_modules/xlsx";
import { parseCsvContent } from "../../admin/src/seo-utils";
import { parseSeoMetadataInput } from "../src/services/seo-metadata";
import { buildLocalizedMetadata } from "../../storefront/src/lib/page-metadata";

describe("bulk catalog SEO columns", () => {
  it("keeps custom SEO text from spreadsheet-style headings", () => {
    const csv = '\uFEFFsku,nameEn,SEO Title,Meta Description\nSKU-1,Test Perfume,"Exact Client Title | Muschio","Exact client description, with punctuation."';
    const { rows } = parseCsvContent(csv);
    expect(rows[0]?.metaTitle).toBe("Exact Client Title | Muschio");
    expect(rows[0]?.metaDescription).toBe("Exact client description, with punctuation.");
  });

  it("keeps the official template columns", () => {
    const { rows } = parseCsvContent("sku,metaTitle,metaDescription\nSKU-2,Provided title,Provided description");
    expect(rows[0]?.metaTitle).toBe("Provided title");
    expect(rows[0]?.metaDescription).toBe("Provided description");
  });

  it("does not let an empty duplicate SEO heading erase supplied text", () => {
    const { rows } = parseCsvContent("sku,Meta Title,SEO Meta Title,SEO Description\nSKU-3,Provided title,,Provided description");
    expect(rows[0]?.metaTitle).toBe("Provided title");
    expect(rows[0]?.metaDescription).toBe("Provided description");
  });

  it("preserves Unicode/Arabic SEO metadata through real .xlsx parsing, API validation, and storefront metadata", () => {
    const worksheet = XLSX.utils.json_to_sheet([
      {
        sku: "SKU-XLSX-1",
        nameEn: "Oud Royal",
        slug: "oud-royal",
        "  SEO Title ": "Oud Royal Extrait — عطر عود ملكي | Custom Brand",
        "Meta Description ": "Rare aged agarwood & saffron — وصف مخصص للعطر (100ml).",
      },
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Muschio Catalog");
    const buffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;

    const parsedWorkbook = XLSX.read(new Uint8Array(buffer), { type: "array" });
    const csvText = XLSX.utils.sheet_to_csv(parsedWorkbook.Sheets[parsedWorkbook.SheetNames[0]!]!);
    const { rows } = parseCsvContent(csvText);

    const seoInput = parseSeoMetadataInput({
      metaTitleEn: rows[0]?.metaTitle,
      metaDescriptionEn: rows[0]?.metaDescription,
    });
    expect(seoInput).toEqual({
      metaTitleEn: "Oud Royal Extrait — عطر عود ملكي | Custom Brand",
      metaDescriptionEn: "Rare aged agarwood & saffron — وصف مخصص للعطر (100ml).",
    });

    const metadata = buildLocalizedMetadata({
      locale: "en",
      path: "/product/oud-royal",
      title: seoInput.metaTitleEn!,
      description: seoInput.metaDescriptionEn!,
    });
    expect(metadata.title).toEqual({ absolute: "Oud Royal Extrait — عطر عود ملكي | Custom Brand" });
    expect(metadata.description).toBe("Rare aged agarwood & saffron — وصف مخصص للعطر (100ml).");
    expect(metadata.openGraph?.title).toBe("Oud Royal Extrait — عطر عود ملكي | Custom Brand");
  });

  it("omits blank SEO values when building an update payload so existing metadata is preserved", () => {
    const { rows } = parseCsvContent("sku,nameEn,metaTitle,metaDescription\nSKU-BLANK,Existing Perfume,,");
    const row = rows[0]!;
    const seoPayload = parseSeoMetadataInput({
      ...(row.metaTitle?.trim() ? { metaTitleEn: row.metaTitle.trim() } : {}),
      ...(row.metaDescription?.trim() ? { metaDescriptionEn: row.metaDescription.trim() } : {}),
    });
    expect(seoPayload).toEqual({});
  });
});
