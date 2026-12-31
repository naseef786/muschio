import {
  Note,
  Cart,
  AddToCartInput,
  CheckoutPayload,
  AIScentConsultationInput,
  AIScentConsultationResponse,
  ClientProfile,
  SavedAddress,
  CreateSavedAddress,
  StorefrontPolicyConfig,
  NewsletterPreference,
} from "@muschio/types";
import { z } from "zod/v3";
import { StorefrontProductSchema, StorefrontProduct } from "@muschio/types";
import { StorefrontOrderSchema, StorefrontOrder } from "@muschio/types";

export function resolveApiBase(): string {
  // On the browser client, always use relative /api/v1 when running on same-origin,
  // localhost/127.0.0.1, or a preview (*.vercel.app) domain so baked production URLs
  // cannot hijack local production builds or preview deployments.
  if (typeof window !== "undefined") {
    const envUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
    if (envUrl && envUrl.startsWith("http")) {
      try {
        const targetOrigin = new URL(envUrl).origin;
        const currentHost = window.location.hostname;
        const isLocalBrowser = currentHost === "localhost" || currentHost === "127.0.0.1";
        const isPreviewBrowser = currentHost.endsWith(".vercel.app");
        if (targetOrigin === window.location.origin || isLocalBrowser || isPreviewBrowser) {
          return "/api/v1";
        }
        return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`;
      } catch {
        return "/api/v1";
      }
    }
    return "/api/v1";
  }

  // Server-side (SSR in Node.js / Vercel Serverless Function)
  if (process.env.API_URL?.startsWith("http")) {
    const apiUrl = process.env.API_URL.replace(/\/$/, "");
    return apiUrl.endsWith("/api/v1") ? apiUrl : `${apiUrl}/api/v1`;
  }
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}/api/v1`;
  }
  const envUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (envUrl && envUrl.startsWith("http")) {
    return envUrl.endsWith("/api/v1") ? envUrl : `${envUrl}/api/v1`;
  }

  if (process.env.NEXT_PUBLIC_SITE_URL) {
    const site = process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
    return `${site}/api/v1`;
  }

  // Canonical public custom domain (unrestricted by Vercel deployment preview SSO protection)
  if (process.env.VERCEL || process.env.NODE_ENV === "production") {
    return "https://www.muschio.ae/api/v1";
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/api/v1`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}/api/v1`;
  }

  const port = process.env.PORT || 3000;
  return `http://127.0.0.1:${port}/api/v1`;
}

let sessionRequest: Promise<string | null> | null = null;
async function guestToken(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem("muschio_session_token");
  if (token) return token;
  if (!sessionRequest) {
    sessionRequest = (async () => {
      try {
        const apiBase = resolveApiBase();
        const response = await fetch(`${apiBase}/sessions/guest`, {
          method: "POST",
          credentials: "include",
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) return null;
        const result = await response.json();
        if (typeof result.data?.token !== "string") return null;
        localStorage.setItem("muschio_session_token", result.data.token);
        return result.data.token as string;
      } catch {
        return null;
      } finally {
        sessionRequest = null;
      }
    })();
  }
  return sessionRequest;
}

export function saveOrderAccessToken(orderNumber: string | undefined | null, token?: string | null) {
  if (typeof window === "undefined" || !orderNumber || !token) return;
  try {
    sessionStorage.setItem(`muschio_order_access:${orderNumber.trim().toUpperCase()}`, token);
  } catch {
    // HttpOnly cookie remains the primary authorization mechanism.
  }
}

export function getStoredOrderAccessToken(orderNumber?: string | null): string | null {
  if (typeof window === "undefined" || !orderNumber) return null;
  try {
    return sessionStorage.getItem(`muschio_order_access:${orderNumber.trim().toUpperCase()}`);
  } catch {
    return null;
  }
}

function resolveOrderAccessHeaderForEndpoint(endpoint: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  const match = endpoint.match(/^\/orders\/(?:lookup\/|live\/)?([^/?]+)/);
  if (!match || !match[1]) return {};
  const seg = decodeURIComponent(match[1]);
  if (["recovery", "cancel"].includes(seg)) return {};
  const token = getStoredOrderAccessToken(seg);
  return token ? { "x-order-access": token } : {};
}

function isSecuredEndpoint(endpoint: string): boolean {
  if (/^\/orders\/recovery\//.test(endpoint)) return false;
  return /^\/(cart|checkout|orders|notifications|payments\/session|returns|auth\/(me|profile)|customers\/(addresses|sync))(\/|\?|$)/.test(
    endpoint,
  );
}

function buildApiInit(
  secured: boolean,
  token: string | null,
  options?: RequestInit,
  timeoutMs = 30000,
  extraHeaders?: Record<string, string>,
): RequestInit {
  return {
    ...options,
    credentials: options?.credentials ?? "include",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "x-storefront-session": token, Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {}),
      ...(options?.headers || {}),
    },
    ...(secured ||
    options?.cache === "no-store" ||
    options?.next === undefined ||
    (options?.method && options.method !== "GET")
      ? { cache: "no-store" as const }
      : {}),
    signal: options?.signal ?? AbortSignal.timeout(timeoutMs),
  };
}

async function apiRequest<T>(
  endpoint: string,
  options?: RequestInit & { timeoutMs?: number },
): Promise<T | null> {
  const apiBase = resolveApiBase();
  try {
    const secured = isSecuredEndpoint(endpoint);
    const isOrderEndpoint = /^\/orders(\/|\?|$)/.test(endpoint);
    let token = secured ? await guestToken() : null;
    if (secured && !token && !isOrderEndpoint) return null;
    const extraHeaders = resolveOrderAccessHeaderForEndpoint(endpoint);
    const timeoutMs = options?.timeoutMs ?? 30000;
    let res = await fetch(
      `${apiBase}${endpoint}`,
      buildApiInit(secured, token, options, timeoutMs, extraHeaders),
    );

    if (res.status === 401 && secured && !isOrderEndpoint && typeof window !== "undefined") {
      localStorage.removeItem("muschio_session_token");
      token = await guestToken();
      if (token) {
        res = await fetch(
          `${apiBase}${endpoint}`,
          buildApiInit(secured, token, options, timeoutMs, extraHeaders),
        );
      }
    }

    if (!res.ok) {
      if (res.status === 401 && secured && !isOrderEndpoint && typeof window !== "undefined") {
        localStorage.removeItem("muschio_session_token");
      }
      console.warn(`API request to ${endpoint} returned status ${res.status}`);
      return null;
    }

    const data = await res.json();
    return data.data as T;
  } catch (err) {
    if (process.env.NODE_ENV !== "production") {
      console.warn(`API request to ${apiBase}${endpoint} failed:`, err);
    }
    return null;
  }
}

async function strictApiRequest<T>(
  endpoint: string,
  options?: RequestInit & { timeoutMs?: number },
): Promise<T> {
  const apiBase = resolveApiBase();
  const secured = isSecuredEndpoint(endpoint);
  const isOrderEndpoint = /^\/(orders|returns)(\/|\?|$)/.test(endpoint);
  let token = secured ? await guestToken() : null;
  if (secured && !token && !isOrderEndpoint) {
    throw new Error("Unable to initialize checkout session. Please refresh and try again.");
  }

  const extraHeaders = resolveOrderAccessHeaderForEndpoint(endpoint);
  const timeoutMs = options?.timeoutMs ?? 60000;
  let res: Response;
  try {
    res = await fetch(
      `${apiBase}${endpoint}`,
      buildApiInit(secured, token, options, timeoutMs, extraHeaders),
    );
    if (res.status === 401 && secured && !isOrderEndpoint && typeof window !== "undefined") {
      localStorage.removeItem("muschio_session_token");
      token = await guestToken();
      if (token) {
        res = await fetch(
          `${apiBase}${endpoint}`,
          buildApiInit(secured, token, options, timeoutMs, extraHeaders),
        );
      }
    }
  } catch (err: any) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      throw new Error("Request timed out. Please check your connection and try again.");
    }
    throw new Error("Network error while communicating with Muschio. Please try again.");
  }

  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    if (res.status === 401 && secured && !isOrderEndpoint && typeof window !== "undefined") {
      localStorage.removeItem("muschio_session_token");
    }
    const err = new Error(
      payload?.error?.message || payload?.message || `Request failed (status ${res.status})`,
    ) as Error & { code?: string; status?: number };
    err.code = payload?.error?.code;
    err.status = res.status;
    throw err;
  }

  if (!payload || payload.data === undefined || payload.data === null) {
    throw new Error("Request did not return expected details. Please try again.");
  }

  return payload.data as T;
}

function normalizeRawStorefrontProduct(raw: any): StorefrontProduct {
  const brandName = raw.brand?.name || "Haute Niche";
  const brandSlug = raw.brand?.slug || brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const rawVariants = Array.isArray(raw.variants) ? raw.variants : [];

  const variants = rawVariants.map((v: any, idx: number) => {
    const volNum = v.volumeMl ?? (typeof v.volume === "number" ? v.volume : parseInt(String(v.volume || "").replace(/[^0-9]/g, "")) || 100);
    const volLabel = typeof v.volume === "string" && v.volume ? v.volume : `${volNum}ml`;
    const regPrice = Number(v.basePrice ?? v.regularPrice ?? v.originalPrice ?? (v.compareAtPrice && v.compareAtPrice > v.price ? v.compareAtPrice : v.price)) || 0;
    const rawDisc = v.discountPrice !== null && v.discountPrice !== undefined
      ? Number(v.discountPrice)
      : (v.salePrice ? Number(v.salePrice) : (v.compareAtPrice && v.compareAtPrice > v.price ? Number(v.price) : null));
    const hasDisc = rawDisc !== null && rawDisc > 0 && rawDisc < regPrice;
    const sellingPrice = hasDisc ? rawDisc! : (Number(v.price) || regPrice);
    const stockRaw = v.stock ?? v.stockQuantity ?? v.availableQuantity;
    const stock = stockRaw !== undefined && stockRaw !== null && Number.isFinite(Number(stockRaw))
      ? Math.max(0, Number(stockRaw))
      : 0;

    return {
      id: String(v.id || `v-${idx}`),
      sku: String(v.sku || `${raw.slug}-${volNum}`),
      volume: volLabel,
      volumeMl: volNum,
      sizeLabelEn: v.sizeLabelEn || `${volLabel} Flacon`,
      sizeLabelAr: v.sizeLabelAr || `${volNum} مل`,
      basePrice: regPrice,
      regularPrice: regPrice,
      originalPrice: regPrice,
      price: sellingPrice,
      compareAtPrice: hasDisc ? regPrice : (v.compareAtPrice ? Number(v.compareAtPrice) : null),
      discountPrice: hasDisc ? rawDisc : null,
      salePrice: hasDisc ? rawDisc : null,
      isSampleVial: Boolean(v.isSampleVial),
      stock,
      stockQuantity: stock,
      availableQuantity: stock,
      warehouse: v.warehouse || "DXB-MAIN",
      isDefault: Boolean(v.isDefault),
    };
  });

  return {
    id: String(raw.id || raw.slug),
    slug: String(raw.slug),
    nameEn: String(raw.nameEn || raw.name || ""),
    nameAr: String(raw.nameAr || raw.name || raw.nameEn || ""),
    descriptionEn: String(raw.descriptionEn || ""),
    descriptionAr: String(raw.descriptionAr || ""),
    concentration: String(raw.concentration || "EXTRAIT_DE_PARFUM"),
    gender: String(raw.gender || "UNISEX"),
    images: Array.isArray(raw.images) && raw.images.length > 0 ? raw.images : ["/product-placeholder.svg"],
    brand: {
      name: brandName,
      slug: brandSlug,
      type: raw.brand?.type || "NICHE",
    },
    scentFamily: raw.scentFamily
      ? {
          slug: raw.scentFamily.slug || "woody-amber",
          nameEn: raw.scentFamily.nameEn || "Woody Amber",
          nameAr: raw.scentFamily.nameAr || "عنبر خشبي",
        }
      : null,
    perfumer: raw.perfumer || null,
    perfumerBio: raw.perfumerBio || null,
    variants,
    notes: Array.isArray(raw.notes)
      ? raw.notes.map((n: any) => ({
          nameEn: String(n.nameEn || n.name || ""),
          nameAr: String(n.nameAr || n.name || n.nameEn || ""),
          position: (["TOP", "HEART", "BASE"].includes(n.position) ? n.position : "TOP") as "TOP" | "HEART" | "BASE",
          slug: String(n.slug || n.slugEn || ""),
        }))
      : [],
    tags: Array.isArray(raw.tags)
      ? raw.tags.map((t: any) => ({
          id: String(t.tag?.id || t.id || ""),
          nameEn: String(t.tag?.nameEn || t.nameEn || ""),
          nameAr: String(t.tag?.nameAr || t.nameAr || t.nameEn || ""),
          slug: String(t.tag?.slug || t.slug || ""),
          colorHex: t.tag?.colorHex || t.colorHex || "#171717",
          isFeatured: Boolean(t.tag?.isFeatured ?? t.isFeatured),
        }))
      : [],
  };
}

export const muschioApi = {
  // Tags
  async getTags(params?: Record<string, any>): Promise<any[] | null> {
    try {
      const query = params ? new URLSearchParams(params).toString() : "";
      return await apiRequest<any[]>(`/tags${query ? `?${query}` : ""}`);
    } catch (e) {
      console.error("Error in getTags:", e);
      return [];
    }
  },
  async quoteDelivery(input: {
    country: string;
    subtotal: number;
    currency: "AED";
  }) {
    return apiRequest<unknown>("/delivery/quote", {
      method: "POST",
      body: JSON.stringify(input),
      cache: "no-store",
    });
  },
  // Products
  async getProducts(
    params?: Record<string, any>,
  ): Promise<StorefrontProduct[] | null> {
    try {
      const query = params ? new URLSearchParams(params).toString() : "";
      const result = await apiRequest<unknown>(
        `/products${query ? `?${query}` : ""}`,
        { cache: "no-store" },
      );
      const rawList = Array.isArray(result)
        ? result
        : Array.isArray((result as any)?.items)
          ? (result as any).items
          : [];
      if (rawList.length > 0) {
        const validated: StorefrontProduct[] = [];
        for (const item of rawList) {
          const parsed = StorefrontProductSchema.safeParse(item);
          if (parsed.success) {
            validated.push(parsed.data);
          } else if (item && (item as any).slug) {
            validated.push(normalizeRawStorefrontProduct(item));
          } else {
            console.warn(`Product ${item?.slug} failed schema validation:`, parsed.error.issues);
          }
        }
        if (validated.length > 0) {
          if (params?.limit && typeof params.limit === "number") {
            return validated.slice(0, params.limit);
          }
          return validated;
        }
      }
    } catch (e) {
      console.error("Error in getProducts:", e);
    }
    return [];
  },

  // Live Catalog Search across flacons, houses, notes and olfactory accords
  async recordSearch(term: string) {
    return apiRequest("/search/record", { method: "POST", body: JSON.stringify({ term }) });
  },
  async searchCatalog(
    query: string,
    options?: { limit?: number; family?: string; signal?: AbortSignal; strict?: boolean },
  ): Promise<Array<{
    id: string;
    slug: string;
    nameEn: string;
    nameAr: string;
    brandName: string;
    brandType?: string;
    concentration: string;
    price: number;
    compareAtPrice?: number | null;
    image: string;
    secondaryImage?: string;
    images?: string[];
    inStock?: boolean;
    scentFamily?: string;
    scentFamilySlug?: string;
    topAccords: string[];
    prominentNotes: string[];
    variants?: Array<{
      id: string;
      sku: string;
      volume: string;
      volumeMl: number;
      price: number;
      compareAtPrice: number | null;
      stock: number;
      isSampleVial: boolean;
    }>;
  }>> {
    try {
      const q = (query || "").trim();
      if (!q) return [];
      const params = new URLSearchParams({ q });
      if (options?.limit) params.set("limit", String(options.limit));
      if (options?.family) params.set("family", options.family);
      const res = await apiRequest<any>(`/search?${params.toString()}`, { signal: options?.signal, cache: "no-store" });
      if (res === null && options?.strict) throw new Error("Search is temporarily unavailable.");
      return Array.isArray(res) ? res : [];
    } catch (e) {
      console.error("Error in searchCatalog:", e);
      if (options?.strict) throw e;
      return [];
    }
  },

  async getProductBySlug(slug: string): Promise<StorefrontProduct | null> {
    try {
      const result = await apiRequest<{ product?: unknown } | unknown>(
        `/products/${encodeURIComponent(slug)}`,
        { cache: "no-store" },
      );
      const rawProduct = (result as any)?.product ?? result;
      if (rawProduct && rawProduct.slug) {
        const parsed = StorefrontProductSchema.safeParse(rawProduct);
        if (parsed.success && parsed.data) return parsed.data;
        console.warn(`Product ${slug} schema warning:`, parsed.error?.issues);
        return normalizeRawStorefrontProduct(rawProduct);
      }
    } catch (e) {
      console.error(`Error in getProductBySlug(${slug}):`, e);
    }
    return null;
  },

  // Scent Profiles
  async getScentProfiles(): Promise<any[] | null> {
    const result = await apiRequest<any[]>("/scent-profiles", { cache: "no-store" });
    return Array.isArray(result) ? result : null;
  },

  async getScentProfileBySlug(slug: string): Promise<any | null> {
    return apiRequest<any>(`/scent-profiles/${slug}`, { cache: "no-store" });
  },

  async getProductsByScentProfile(slug: string): Promise<any | null> {
    return apiRequest<any>(`/scent-profiles/${slug}/products`, { cache: "no-store" });
  },

  // Discovery Set Authoritative Offer
  async getDiscoverySetOffer(): Promise<{
    available: boolean;
    requiredCount: number;
    product: {
      id: string;
      slug: string;
      nameEn: string;
      nameAr: string;
      descriptionEn: string;
      descriptionAr: string;
      brandName: string;
      images: string[];
    } | null;
    variant: {
      id: string;
      sku: string;
      price: number;
      compareAtPrice: number | null;
      currency: "AED";
      stock: number;
    } | null;
    voucher: {
      active: boolean;
      value: number;
      currency: "AED";
      descriptionEn: string | null;
      descriptionAr: string | null;
    } | null;
    sampleCount: number;
  } | null> {
    return apiRequest<any>("/discovery-sets/offer", { cache: "no-store" });
  },

  // Notes
  async getNotes(params?: Record<string, any>): Promise<Note[] | null> {
    const query = params ? new URLSearchParams(params).toString() : "";
    const result = await apiRequest<Note[]>(`/notes${query ? `?${query}` : ""}`, { cache: "no-store" });
    return Array.isArray(result) ? result : null;
  },

  async getNoteBySlug(slug: string): Promise<Note | null> {
    const res = await apiRequest<Note>(`/notes/${slug}`);
    return res || null;
  },

  async getPerfumesByNoteSlug(slug: string): Promise<any | null> {
    return apiRequest<any>(`/notes/${slug}/products`);
  },

  // Brands
  async getBrands(): Promise<any[] | null> {
    const result = await apiRequest<any[]>("/brands", { cache: "no-store" });
    return Array.isArray(result) ? result : null;
  },

  async getBrandBySlug(slug: string): Promise<any | null> {
    const res = await apiRequest<any>(`/brands/${encodeURIComponent(slug)}`);
    return res || null;
  },

  // Scent Families
  async getScentFamilies(): Promise<any[] | null> {
    try {
      const result = await apiRequest<any[]>("/scent-families");
      if (Array.isArray(result) && result.length > 0) return result;
    } catch {
      // Fallback
    }
    return [];
  },

  // Cart
  async getCart(
    guestSessionId?: string,
    customerId?: string,
  ): Promise<Cart | null> {
    const params = new URLSearchParams();
    if (guestSessionId) params.append("guestSessionId", guestSessionId);
    if (customerId) params.append("customerId", customerId);
    return apiRequest<Cart>(`/cart?${params.toString()}`);
  },

  async addToCart(input: AddToCartInput): Promise<Cart | null> {
    return strictApiRequest<Cart>("/cart/items", {
      method: "POST",
      body: JSON.stringify(input),
      timeoutMs: 45000,
    });
  },

  async updateCartItem(itemId: string, quantity: number): Promise<any | null> {
    return strictApiRequest<any>(`/cart/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
      timeoutMs: 45000,
    });
  },

  // Checkout & Payments
  async submitCheckout(payload: CheckoutPayload): Promise<any | null> {
    return strictApiRequest<any>("/checkout", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 60000,
    });
  },

  async initiatePayment(payload: {
    orderId: string;
    amount: number | any;
    currency?: string;
    returnUrl: string;
    cancelUrl?: string;
    customerEmail?: string;
    customerPhone?: string;
  }): Promise<{ redirectUrl?: string; status?: string; id?: string } | null> {
    return apiRequest<any>("/payments/initiate", {
      method: "POST",
      body: JSON.stringify(payload),
      timeoutMs: 45000,
    });
  },

  async initiatePaymentSession(request: any, orderNumber?: string): Promise<any | null> {
    const extraToken = orderNumber ? getStoredOrderAccessToken(orderNumber) : null;
    return strictApiRequest<any>("/payments/session", {
      method: "POST",
      body: JSON.stringify(request),
      timeoutMs: 45000,
      headers: extraToken ? { "x-order-access": extraToken } : undefined,
    });
  },

  async verifyPaymentSession(sessionId: string): Promise<any | null> {
    const res = await apiRequest<any>("/payments/verify-session", {
      method: "POST",
      body: JSON.stringify({ sessionId }),
      timeoutMs: 45000,
    });
    if (res?.order?.orderNumber && res?.orderAccessToken) {
      saveOrderAccessToken(res.order.orderNumber, res.orderAccessToken);
    }
    return res;
  },
  async getPolicies(): Promise<
    (StorefrontPolicyConfig & {
      freeShippingThreshold?: number;
      deliveryEnabled?: boolean;
      deliveryServices?: any[];
    }) | null
  > {
    return apiRequest("/policies", { cache: "no-store" });
  },
  async requestOrderRecovery(payload: {
    orderNumber: string;
    email: string;
    locale?: "en" | "ar";
  }): Promise<{ submitted: boolean; expiresInMinutes: number; message: string }> {
    return strictApiRequest("/orders/recovery/request", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  },
  async verifyOrderRecovery(payload: {
    orderNumber: string;
    email: string;
    otp: string;
  }): Promise<{
    verified: boolean;
    orderNumber: string;
    mode: string;
    orderAccessToken?: string;
    order: StorefrontOrder | null;
  }> {
    const res = await strictApiRequest<any>("/orders/recovery/verify", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    if (res?.orderNumber && res?.orderAccessToken) {
      saveOrderAccessToken(res.orderNumber, res.orderAccessToken);
    }
    return res;
  },
  async exchangeOrderAccessToken(payload: {
    token: string;
    orderNumber?: string;
  }): Promise<{
    verified: boolean;
    orderNumber: string;
    mode: string;
    orderAccessToken?: string;
    order: StorefrontOrder | null;
  }> {
    const res = await strictApiRequest<any>("/orders/recovery/exchange", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
    });
    if (res?.orderNumber && res?.orderAccessToken) {
      saveOrderAccessToken(res.orderNumber, res.orderAccessToken);
    }
    return res;
  },
  async fetchOrderStrict(
    orderNumber: string,
    options?: { token?: string; accessToken?: string },
  ): Promise<StorefrontOrder> {
    const params = new URLSearchParams();
    if (options?.token) params.append("token", options.token);
    const queryString = params.toString();
    const extraToken = options?.accessToken || getStoredOrderAccessToken(orderNumber);
    const raw = await strictApiRequest<unknown>(
      `/orders/lookup/${encodeURIComponent(orderNumber)}${queryString ? `?${queryString}` : ""}`,
      {
        cache: "no-store",
        headers: extraToken ? { "x-order-access": extraToken } : undefined,
      },
    );
    const parsed = StorefrontOrderSchema.safeParse(raw);
    return parsed.success ? parsed.data : (raw as StorefrontOrder);
  },
  async cancelOrder(payload: {
    orderNumber: string;
    reason: string;
    token?: string;
  }): Promise<any> {
    const extraToken = getStoredOrderAccessToken(payload.orderNumber);
    return strictApiRequest<any>("/orders/cancel", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
      headers: extraToken ? { "x-order-access": extraToken } : undefined,
    });
  },
  async requestOrderReturn(payload: {
    orderId?: string;
    orderNumber?: string;
    phone?: string;
    reason: string;
    requestedAction?: "REFUND" | "EXCHANGE" | "STORE_CREDIT" | "REPLACEMENT";
    notes?: string;
    evidenceImages?: string[];
    items: Array<{ orderItemId: string; quantity: number }>;
    token?: string;
  }): Promise<any> {
    const extraToken = getStoredOrderAccessToken(payload.orderNumber);
    return strictApiRequest<any>("/returns", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
      headers: extraToken ? { "x-order-access": extraToken } : undefined,
    });
  },
  getOrderReceiptUrl(
    orderNumber: string,
    options?: {
      locale?: "en" | "ar";
      download?: boolean;
      format?: "pdf" | "html";
      token?: string | null;
      check?: boolean;
    },
  ): string {
    const params = new URLSearchParams();
    if (options?.locale) params.set("locale", options.locale);
    if (options?.download) params.set("download", "1");
    if (options?.format) params.set("format", options.format);
    if (options?.token) params.set("token", options.token);
    if (options?.check) params.set("check", "1");
    const qs = params.toString();
    return `${resolveApiBase()}/orders/${encodeURIComponent(orderNumber)}/receipt${qs ? `?${qs}` : ""}`;
  },
  async getOrderDocuments(
    orderNumber: string,
    options?: { token?: string | null },
  ): Promise<{ documents: any[]; compliance?: any } | null> {
    const params = new URLSearchParams();
    if (options?.token) params.set("token", options.token);
    const qs = params.toString();
    return apiRequest<{ documents: any[]; compliance?: any }>(
      `/orders/${encodeURIComponent(orderNumber)}/documents${qs ? `?${qs}` : ""}`,
      {
        cache: "no-store",
        headers: options?.token ? { "x-order-access": options.token } : undefined,
      },
    );
  },
  getOrderDocumentPdfUrl(
    orderNumber: string,
    documentId: string,
    options?: { download?: boolean; token?: string | null },
  ): string {
    const params = new URLSearchParams();
    if (options?.download) params.set("download", "1");
    if (options?.token) params.set("token", options.token);
    const qs = params.toString();
    return `${resolveApiBase()}/orders/${encodeURIComponent(orderNumber)}/documents/${encodeURIComponent(documentId)}/pdf${qs ? `?${qs}` : ""}`;
  },
  async getOrderTracking(
    orderNumber: string,
    options?: { email?: string; phone?: string; token?: string },
  ): Promise<any | null> {
    const params = new URLSearchParams();
    if (options?.email) params.append("email", options.email);
    if (options?.phone) params.append("phone", options.phone);
    if (options?.token) params.append("token", options.token);
    const queryString = params.toString();

    return apiRequest<any>(
      `/orders/lookup/${encodeURIComponent(orderNumber)}${queryString ? `?${queryString}` : ""}`,
      { cache: "no-store" },
    );
  },
  async getPaymentAvailability(context?: {
    country?: string;
    emirate?: string;
    subtotal?: number;
    deliveryServiceId?: string;
  }): Promise<{
    methods: string[];
    preferredMethod?: string | null;
    allDisabled?: boolean;
    stripeConfigured?: boolean;
    methodConfigs?: Record<string, any>;
    codRules?: { serviceChargeAed?: number; minOrderAed?: number | null; maxOrderAed?: number | null };
    suspendCheckoutReasonEn?: string;
    suspendCheckoutReasonAr?: string;
    reasons?: Record<string, string>;
    version?: number;
  } | null> {
    const params = new URLSearchParams();
    if (context?.country) params.set("country", context.country);
    if (context?.emirate) params.set("emirate", context.emirate);
    if (typeof context?.subtotal === "number" && Number.isFinite(context.subtotal)) {
      params.set("subtotal", String(context.subtotal));
    }
    if (context?.deliveryServiceId) params.set("deliveryServiceId", context.deliveryServiceId);
    const qs = params.toString();
    return apiRequest(`/payments/availability${qs ? `?${qs}` : ""}`, {
      cache: "no-store",
    });
  },
  async getOrder(
    orderNumber: string,
    options?: { email?: string; phone?: string; token?: string },
  ): Promise<StorefrontOrder | null> {
    const params = new URLSearchParams();
    if (options?.email) params.append("email", options.email);
    if (options?.phone) params.append("phone", options.phone);
    if (options?.token) params.append("token", options.token);
    const queryString = params.toString();

    const result = await apiRequest<unknown>(
      `/orders/lookup/${encodeURIComponent(orderNumber)}${queryString ? `?${queryString}` : ""}`,
      { cache: "no-store" },
    );
    const parsed = StorefrontOrderSchema.safeParse(result);
    return parsed.success ? parsed.data : null;
  },
  async getMyOrders(): Promise<StorefrontOrder[] | null> {
    const result = await apiRequest<unknown>("/orders", { cache: "no-store" });
    const parsed = z.array(StorefrontOrderSchema).safeParse(result);
    return parsed.success ? parsed.data : null;
  },
  async getMyNotifications(): Promise<{ notifications: any[]; unreadCount: number } | null> {
    return apiRequest<{ notifications: any[]; unreadCount: number }>("/notifications", {
      cache: "no-store",
    });
  },
  async markNotificationRead(payload: { notificationId?: string; markAll?: boolean }): Promise<{ updated: number } | null> {
    return apiRequest<{ updated: number }>("/notifications/read", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  },

  // Customer Authentication & Private Client Privilege
  async loginCustomer(email: string, password?: string): Promise<{
    customer: ClientProfile;
    addresses: SavedAddress[];
    token: string;
  } | null> {
    const res = await apiRequest<{
      customer: ClientProfile;
      addresses: SavedAddress[];
      token: string;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
      cache: "no-store",
    });
    if (res?.token && typeof window !== "undefined") {
      localStorage.setItem("muschio_session_token", res.token);
    }
    return res;
  },

  async registerCustomer(data: {
    name: string;
    email: string;
    phone?: string;
    password?: string;
  }): Promise<{
    customer: ClientProfile;
    addresses: SavedAddress[];
    token: string;
  } | null> {
    const res = await apiRequest<{
      customer: ClientProfile;
      addresses: SavedAddress[];
      token: string;
    }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
      cache: "no-store",
    });
    if (res?.token && typeof window !== "undefined") {
      localStorage.setItem("muschio_session_token", res.token);
    }
    return res;
  },

  async getCustomerProfile(): Promise<{
    customer: ClientProfile;
    addresses: SavedAddress[];
  } | null> {
    return apiRequest<{
      customer: ClientProfile;
      addresses: SavedAddress[];
    }>("/auth/me", { cache: "no-store" });
  },

  async updateCustomerProfile(data: any): Promise<ClientProfile | null> {
    return apiRequest<ClientProfile>("/auth/profile", {
      method: "PATCH",
      body: JSON.stringify(data),
      cache: "no-store",
    });
  },

  // Saved Addresses
  async getSavedAddresses(): Promise<SavedAddress[] | null> {
    return apiRequest<SavedAddress[]>("/customers/addresses", {
      cache: "no-store",
    });
  },

  async createSavedAddress(
    input: CreateSavedAddress,
  ): Promise<SavedAddress | null> {
    return apiRequest<SavedAddress>("/customers/addresses", {
      method: "POST",
      body: JSON.stringify(input),
      cache: "no-store",
    });
  },

  async updateSavedAddress(
    id: string,
    input: Partial<CreateSavedAddress>,
  ): Promise<SavedAddress | null> {
    return apiRequest<SavedAddress>(`/customers/addresses/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
      cache: "no-store",
    });
  },

  async deleteSavedAddress(id: string): Promise<boolean> {
    const res = await apiRequest<{ success: boolean }>(
      `/customers/addresses/${encodeURIComponent(id)}`,
      {
        method: "DELETE",
        cache: "no-store",
      },
    );
    return Boolean(res?.success);
  },

  async setDefaultSavedAddress(id: string): Promise<SavedAddress | null> {
    return apiRequest<SavedAddress>(
      `/customers/addresses/${encodeURIComponent(id)}/default`,
      {
        method: "POST",
        cache: "no-store",
      },
    );
  },

  async getCustomerSyncedState(): Promise<{
    cartItems: any[];
    wishlistItems: any[];
  } | null> {
    return apiRequest<{ cartItems: any[]; wishlistItems: any[] }>("/customers/sync", {
      cache: "no-store",
    });
  },

  async syncCustomerState(payload: {
    cartItems?: Array<{ variantId: string; quantity: number }>;
    wishlistSlugs?: string[];
    replaceCart?: boolean;
    replaceWishlist?: boolean;
  }): Promise<{ cartItems: any[]; wishlistItems: any[] } | null> {
    return apiRequest<{ cartItems: any[]; wishlistItems: any[] }>("/customers/sync", {
      method: "POST",
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  },

  // AI Scent Discovery
  async consultAIScent(
    input: AIScentConsultationInput,
  ): Promise<AIScentConsultationResponse | null> {
    return apiRequest<AIScentConsultationResponse>("/ai/scent-discovery", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },

  // Discovery Sets
  async getDiscoverySamples(): Promise<any[] | null> {
    return apiRequest<any[]>("/discovery-sets/samples");
  },

  async validateDiscoverySet(variantIds: string[]): Promise<any | null> {
    return apiRequest<any>("/discovery-sets/validate", {
      method: "POST",
      body: JSON.stringify({ variantIds }),
    });
  },

  // Banners & Homepage CMS
  async getActiveBanners(slot?: string): Promise<any[] | null> {
    const query = slot ? `?slot=${encodeURIComponent(slot)}` : "";
    return apiRequest<any[]>(`/content/banners${query}`);
  },

  async getHomepageSections(): Promise<any[] | null> {
    return apiRequest<any[]>("/content/sections");
  },

  // Collections (Admin Curated & Managed)
  async getCollections(params?: { featured?: boolean }): Promise<any[] | null> {
    const query = params?.featured ? "?featured=true" : "";
    return apiRequest<any[]>(`/collections${query}`);
  },

  async getCollectionBySlug(slug: string): Promise<any | null> {
    return apiRequest<any>(`/collections/${encodeURIComponent(slug)}`);
  },

  // Editorial Journal
  async getBlogPosts(page = 1, limit = 10): Promise<any[] | null> {
    return apiRequest<any[]>(`/blog?page=${page}&limit=${limit}`);
  },

  async getBlogPostBySlug(slug: string): Promise<any | null> {
    return apiRequest<any>(`/blog/${encodeURIComponent(slug)}`);
  },

  // Media & Cloudinary Storage
  async uploadMedia(
    file: string,
    folder = "muschio/general",
    publicId?: string,
  ): Promise<{
    url: string;
    secureUrl: string;
    publicId: string;
    width: number;
    height: number;
    format: string;
  } | null> {
    return apiRequest<{
      url: string;
      secureUrl: string;
      publicId: string;
      width: number;
      height: number;
      format: string;
    }>("/media/upload", {
      method: "POST",
      body: JSON.stringify({ file, folder, publicId }),
    });
  },

  async getUploadSignature(folder = "muschio/uploads"): Promise<{
    signature: string;
    timestamp: number;
    apiKey: string;
    cloudName: string;
    folder: string;
  } | null> {
    return apiRequest<{
      signature: string;
      timestamp: number;
      apiKey: string;
      cloudName: string;
      folder: string;
    }>("/media/sign", {
      method: "POST",
      body: JSON.stringify({ folder }),
    });
  },

  async deleteMedia(publicId: string): Promise<boolean> {
    const res = await apiRequest<{ result: string }>("/media", {
      method: "DELETE",
      body: JSON.stringify({ publicId }),
    });
    return res?.result === "ok";
  },

  getOptimizedMediaUrl(
    publicIdOrUrl: string,
    options?: { width?: number; height?: number; crop?: string; quality?: string },
  ): string {
    const cloudName = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "zwkad4sz";
    if (publicIdOrUrl.startsWith("http://") || publicIdOrUrl.startsWith("https://")) {
      if (publicIdOrUrl.includes("res.cloudinary.com") && options) {
        const parts = publicIdOrUrl.split("/image/upload/");
        if (parts.length === 2) {
          const transforms = [
            options.width ? `w_${options.width}` : null,
            options.height ? `h_${options.height}` : null,
            options.crop ? `c_${options.crop}` : "c_limit",
            options.quality || "q_auto",
            "f_auto",
          ]
            .filter(Boolean)
            .join(",");
          return `${parts[0]}/image/upload/${transforms}/${parts[1]}`;
        }
      }
      return publicIdOrUrl;
    }

    const transforms = [
      options?.width ? `w_${options.width}` : null,
      options?.height ? `h_${options.height}` : null,
      options?.crop ? `c_${options.crop}` : "c_limit",
      options?.quality || "q_auto",
      "f_auto",
    ]
      .filter(Boolean)
      .join(",");

    return `https://res.cloudinary.com/${cloudName}/image/upload/${transforms}/${publicIdOrUrl}`;
  },

  // --- Dynamic Centralized Promotions & Loyalty Engine ---
  async getActivePromotions(): Promise<any[] | null> {
    return apiRequest<any[]>("/promotions/active");
  },

  async quotePromotions(payload: {
    items: Array<{ productId: string; variantId?: string; quantity: number; price: number; brandId?: string; categoryId?: string }>;
    subtotal: number;
    couponCode?: string;
    giftCardCode?: string;
    customerId?: string;
    customerEmail?: string;
  }): Promise<{
    originalSubtotal: number;
    subtotal: number;
    automaticDiscountTotal: number;
    couponDiscountTotal: number;
    giftCardDeduction: number;
    totalDiscount: number;
    finalTotal: number;
    appliedPromotions: Array<{ id: string; name: string; discountAmount: number; type: string }>;
    appliedCoupon?: { code: string; discountAmount: number; type: string } | null;
    appliedGiftCard?: { code: string; appliedAmount: number; remainingBalance: number } | null;
    freeShippingQualified: boolean;
    freeGifts: Array<{ productId: string; title: string; quantity: number }>;
  } | null> {
    return apiRequest("/promotions/quote", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async verifyVoucher(
    code: string,
    cartTotal?: number,
    customerId?: string,
  ): Promise<{
    valid: boolean;
    code: string;
    type?: string;
    discountAmount?: number | null;
    discountPercent?: number | null;
    maxDiscountAmount?: number | null;
    minOrderAmount?: number | null;
    minSpend?: number;
    freeShipping?: boolean;
    nameEn?: string | null;
    nameAr?: string | null;
    isDiscoveryVoucher?: boolean;
    message?: string;
    reason?: string;
  } | null> {
    const params = new URLSearchParams({ code });
    if (cartTotal !== undefined) params.append("cartTotal", String(cartTotal));
    if (customerId) params.append("customerId", customerId);
    const sessionToken =
      typeof window !== "undefined" ? localStorage.getItem("muschio_session_token") : null;
    return apiRequest(`/coupons/verify?${params.toString()}`, {
      headers: sessionToken
        ? { "x-storefront-session": sessionToken, Authorization: `Bearer ${sessionToken}` }
        : undefined,
    });
  },

  async verifyGiftCard(code: string): Promise<{
    valid: boolean;
    code: string;
    balance: number;
    currency: string;
    status: string;
    expiresAt?: string | null;
  } | null> {
    return apiRequest(`/gift-cards/verify?code=${encodeURIComponent(code)}`);
  },

  async getLoyaltyTiers(): Promise<{
    config: any;
    tiers: Array<{
      id: string;
      tier: string;
      nameEn: string;
      nameAr: string;
      thresholdSpend: number;
      multiplier: number;
      benefitsEn: string[];
      benefitsAr: string[];
    }>;
  } | null> {
    return apiRequest("/loyalty/tiers");
  },

  async getLoyaltyHistory(customerId?: string): Promise<{
    points: number;
    tier: string;
    history: Array<{
      id: string;
      type: string;
      points: number;
      balanceAfter: number;
      referenceId?: string;
      note?: string;
      createdAt: string;
    }>;
  } | null> {
    const query = customerId ? `?customerId=${encodeURIComponent(customerId)}` : "";
    return apiRequest(`/loyalty/history${query}`);
  },

  async subscribeNewsletter(payload: {
    email: string;
    locale: "en" | "ar";
    preferences?: NewsletterPreference[];
    source?: string;
    website?: string;
    _timeElapsed?: number;
  }): Promise<{
    ok: boolean;
    status?: "subscribed" | "updated";
    alreadySubscribed?: boolean;
    message?: string;
  }> {
    const apiBase = resolveApiBase();
    try {
      const res = await fetch(`${apiBase}/newsletter/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        cache: "no-store",
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        return {
          ok: false,
          message:
            json?.error?.message ||
            (res.status === 429
              ? "Too many attempts. Please wait a moment and try again."
              : "Could not complete your subscription. Please check your email address."),
        };
      }
      return {
        ok: true,
        status: json.data?.status || "subscribed",
        alreadySubscribed: Boolean(json.data?.alreadySubscribed),
      };
    } catch {
      return {
        ok: false,
        message: "Connection issue. Please try again in a moment.",
      };
    }
  },
};


