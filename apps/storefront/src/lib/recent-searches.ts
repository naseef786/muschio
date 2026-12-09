const RECENT_SEARCHES_KEY = "muschio_recent_searches";
const RECENT_SEARCHES_EVENT = "muschio:recent-searches-updated";
const MAX_RECENT_SEARCHES = 8;

export function readRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function writeRecentSearches(nextList: string[]): string[] {
  const cleaned = nextList
    .map((item) => item.trim())
    .filter((item, idx, arr) => item.length > 0 && arr.findIndex((x) => x.toLowerCase() === item.toLowerCase()) === idx)
    .slice(0, MAX_RECENT_SEARCHES);

  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(cleaned));
      window.dispatchEvent(new CustomEvent(RECENT_SEARCHES_EVENT, { detail: cleaned }));
    } catch {}
  }
  return cleaned;
}

export function pushRecentSearch(term: string): string[] {
  const clean = term.trim();
  if (clean.length < 2) return readRecentSearches();
  const prev = readRecentSearches();
  return writeRecentSearches([clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())]);
}

export function deleteRecentSearch(term: string): string[] {
  const prev = readRecentSearches();
  return writeRecentSearches(prev.filter((item) => item !== term));
}

export function purgeRecentSearches(): string[] {
  if (typeof window !== "undefined") {
    try {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
      window.dispatchEvent(new CustomEvent(RECENT_SEARCHES_EVENT, { detail: [] }));
    } catch {}
  }
  return [];
}

export function subscribeRecentSearches(callback: (items: string[]) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onCustom = (e: Event) => {
    const detail = (e as CustomEvent<string[]>).detail;
    callback(Array.isArray(detail) ? detail : readRecentSearches());
  };
  const onStorage = (e: StorageEvent) => {
    if (e.key === RECENT_SEARCHES_KEY) callback(readRecentSearches());
  };
  window.addEventListener(RECENT_SEARCHES_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(RECENT_SEARCHES_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}
