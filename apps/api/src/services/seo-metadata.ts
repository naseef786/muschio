import { SeoMetadataInputSchema } from "@muschio/types";
import { ApiError } from "../middleware/error-handler";

export function parseSeoMetadataInput(body: Record<string, unknown>) {
  const parsed = SeoMetadataInputSchema.safeParse({
    metaTitleEn: body.metaTitleEn !== undefined ? body.metaTitleEn : body.metaTitle,
    metaTitleAr: body.metaTitleAr,
    metaDescriptionEn: body.metaDescriptionEn !== undefined ? body.metaDescriptionEn : body.metaDescription,
    metaDescriptionAr: body.metaDescriptionAr,
  });
  if (!parsed.success) throw new ApiError(400, "INVALID_INPUT", "SEO titles and descriptions must be text.");
  return Object.fromEntries(Object.entries(parsed.data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => [key, value || null])) as typeof parsed.data;
}
