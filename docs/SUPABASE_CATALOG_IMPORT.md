# Supabase catalog import

The catalog was imported directly through the configured Prisma PostgreSQL connection in `apps/api/.env.local`. No Vercel endpoint was used.

## Source and results

The supplied workbook contained 843 rows, grouped into 793 products by slug. The transaction inserted products, variants, inventory, notes, scent profiles and perfumer links. Existing products and variants were preserved. One duplicate source SKU was disambiguated with the second variant's size.

The database verification found 796 products and 851 variants in total, including the three pre-existing products and eight pre-existing variants. Every variant had an inventory record.

Products with missing or unsupported concentrations, or missing or fractional sizes, are unpublished for review. Fractional sizes retain their exact text in the variant volume and size labels, while the integer `volumeMl` field is zero. The current schema cannot represent fractional millilitres in that field. Unknown concentrations use the schema's EDP fallback while unpublished.

The workbook had no image URLs. After authorization, the supplied photos were uploaded to Cloudinary and linked directly in Supabase. Of 793 imported products, 759 now have Cloudinary images (1,398 image URLs) and 34 retain the storefront placeholder. The remaining products are listed in [catalog-image-review.csv](catalog-image-review.csv). Some filenames refer to different concentrations or gift-set contents, so those matches were left unresolved. No Vercel backend was used.

## Local tooling

`scripts/read-catalog-workbook.py` reads the first worksheet into JSON. Run the importer without `--apply` to validate and summarize the input. The `--apply` flag writes to the database configured in the API's local environment file. Confirm the destination and obtain authorization for each import before using it. The script preserves existing records on conflict and uses a transaction.

```powershell
python scripts/read-catalog-workbook.py <workbook-path> <output-json-path>
node scripts/import-supabase-catalog.cjs <output-json-path>
```
## Image workflow

scripts/match-catalog-images.py matches brand and product names against local photo filenames. It excludes ambiguous matches. Review the manifest before using scripts/link-catalog-cloudinary.cjs. Run it without --apply to preview eligible products. With explicit authorization, --apply uploads the supplied files to Cloudinary and links them through the configured Supabase connection. Existing non-placeholder galleries are preserved. Uploads use content-based IDs with overwrite disabled.

The final database check found all 793 imported products. Ten sampled Cloudinary URLs returned HTTP 200. Remaining placeholders require confirmed photos or explicit product-to-photo mappings.
