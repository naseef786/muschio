import { DiscoverySetService } from "@muschio/api";
import DiscoverySetsClient, { type SampleItem } from "./DiscoverySetsClient";

export const dynamic = "force-dynamic";

export default async function DiscoverySetsPage({ params }: {
  params: Promise<{ locale: "en" | "ar" }>;
}) {
  const { locale } = await params;
  const initialData = await Promise.all([
    DiscoverySetService.getDiscoverySetOffer(),
    DiscoverySetService.getAvailableSampleVials(),
  ]).then(([offer, variants]) => ({
    offer,
    samples: variants.map((variant): SampleItem => ({
      id: variant.id,
      nameEn: variant.product.nameEn,
      nameAr: variant.product.nameAr,
      brand: variant.product.brand?.name || "",
      concentration: String(variant.product.concentration || "").replaceAll("_", " "),
      image: variant.product.images?.[0] || "/product-placeholder.svg",
      notes: variant.product.notes
        .map((productNote) => locale === "ar" ? productNote.note.nameAr : productNote.note.nameEn)
        .slice(0, 3),
    })),
  })).catch(() => null);

  return (
    <DiscoverySetsClient
      locale={locale}
      initialOffer={initialData?.offer || null}
      initialSamples={initialData?.samples || []}
    />
  );
}
