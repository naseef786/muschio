export function collectionPageNumber(value: string | string[] | undefined): number {
  if (value === undefined) return 1;
  return typeof value === "string" && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 0;
}
