import { Router } from "express";
import rateLimit from "express-rate-limit";
import { storefrontProduct } from "../services/storefront-catalog";
import { storefrontCheckoutOrder, storefrontOrder } from "../services/storefront-order";
import { z } from "zod/v3";
import { ApiError } from "../middleware/error-handler";
import {
  createGuestSession,
  requireGuestSession,
  requireCustomerAuth,
  assertCartOwner,
  assertOrderOwner,
} from "../middleware/storefront-auth";
import { CustomerService } from "../services/customer.service";
import { CustomerAdminService } from "../services/customer-admin.service";
import { DeliveryService } from "../services/delivery.service";
import { DeliveryRequestSchema } from "@muschio/types";
import { CatalogService } from "../services/catalog.service";
import { NotesService } from "../services/notes.service";
import { CartService } from "../services/cart.service";
import { CheckoutService } from "../services/checkout.service";
import { NotificationService } from "../services/notification.service";
import { BillingDocumentService } from "../services/billing-document.service";
import { prisma } from "../prisma";
import { PaymentService } from "../services/payment.service";
import { AIScentDiscoveryService } from "../services/ai-discovery.service";
import { DiscoverySetService } from "../services/discovery-set.service";
import { JournalService } from "../services/journal.service";
import { CloudinaryService } from "../services/cloudinary.service";

import { AdminService } from "../services/admin.service";
import { marketService } from "../services/market.service";
import { InventoryService } from "../services/inventory.service";
import { PurchasingService } from "../services/purchasing.service";
import { FulfillmentService } from "../services/fulfillment.service";
import { ReturnsService } from "../services/returns.service";
import { ReviewsService } from "../services/reviews.service";
import { ContentService } from "../services/content.service";
import { SearchService } from "../services/search.service";
import { BannerService } from "../services/banner.service";
import { NewsletterService } from "../services/newsletter.service";
import { OrderLifecycleService } from "../services/order-lifecycle.service";
import { SupportService } from "../services/support.service";
import { SettingsService } from "../services/settings.service";
import { MaintenanceService } from "../services/maintenance.service";
import { verifyStorefrontToken } from "../middleware/storefront-auth";
import {
  GuestOrderAccessService,
  isTrustedMutationOrigin,
} from "../services/guest-order-access.service";
import { requireAdminAuth, requireRoles } from "../middleware/auth";
import {
  ProductFilterSchema,
  NoteFilterQuerySchema,
  AddToCartInputSchema,
  CheckoutPayloadSchema,
  PaymentSessionRequestSchema,
  AIScentConsultationInputSchema,
  CreateReviewInputSchema,
  CustomerLoginSchema,
  CustomerRegisterSchema,
  CreateSavedAddressSchema,
  AdminCustomerIdSchema,
  AdminCustomerListQuerySchema,
  GuestRecoveryRequestSchema,
  GuestRecoveryVerifySchema,
  GuestOrderLinkExchangeSchema,
  MaintenanceModeInputSchema,
} from "@muschio/types";
import { AdminRole, BannerSlot, HomepageSectionType } from "@prisma/client";

const router: Router = Router();

router.get("/maintenance-status", async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ success: true, data: await MaintenanceService.getStatus() });
});

router.get("/admin/maintenance", requireAdminAuth, requireRoles([AdminRole.SUPER_ADMIN]), async (_req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ success: true, data: await MaintenanceService.getStatus() });
});

router.post("/admin/maintenance", requireAdminAuth, requireRoles([AdminRole.SUPER_ADMIN]), async (req, res, next) => {
  try {
    const parsed = MaintenanceModeInputSchema.safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, "INVALID_INPUT", "enabled must be a boolean");
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: await MaintenanceService.setManualEnabled(parsed.data.enabled, req.admin!.id) });
  } catch (error) {
    next(error);
  }
});

router.use(async (req, _res, next) => {
  if (
    req.path.startsWith("/admin/") ||
    req.path.startsWith("/webhooks/") ||
    req.path === "/payments/webhook" ||
    req.path === "/payments/stripe-webhook" ||
    req.path.startsWith("/internal/")
  ) return next();

  const status = await MaintenanceService.getStatus();
  if (status.enabled) return next(new ApiError(503, "MAINTENANCE_MODE", "The shop is temporarily unavailable"));
  return next();
});

const sessionLimiter = rateLimit({
  windowMs: 60000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
const newsletterLimiter = rateLimit({
  windowMs: 60000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

router.post("/sessions/guest", sessionLimiter, (_req, res, next) => {
  try {
    const token = createGuestSession();
    res.setHeader("Cache-Control", "no-store");
    res.append("Set-Cookie", GuestOrderAccessService.buildGuestSessionSetCookie(token));
    res.json({ success: true, data: { token } });
  } catch (error) {
    next(error);
  }
});

// -------------------------------------------------------------
// 0. AUTHENTICATION & PRIVATE CLIENT PRIVILEGE
// -------------------------------------------------------------

router.post("/auth/login", loginLimiter, async (req, res, next) => {
  try {
    const input = CustomerLoginSchema.parse(req.body);
    const result = await CustomerService.login(input);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (error) {
    next(error);
  }
});

router.post("/auth/register", sessionLimiter, async (req, res, next) => {
  try {
    const input = CustomerRegisterSchema.parse(req.body);
    const result = await CustomerService.register(input);
    res.setHeader("Cache-Control", "no-store");
    res
      .status(201)
      .json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (error) {
    next(error);
  }
});

router.get("/auth/me", requireCustomerAuth, async (req, res, next) => {
  try {
    const result = await CustomerService.getProfile(req.customerId!);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (error) {
    next(error);
  }
});

router.patch("/auth/profile", requireCustomerAuth, async (req, res, next) => {
  try {
    const result = await CustomerService.updateProfile(
      req.customerId!,
      req.body,
    );
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (error) {
    next(error);
  }
});

// -------------------------------------------------------------
// 0.1 SAVED ADDRESS BOOK (PRIVATE CLIENT)
// -------------------------------------------------------------

router.get(
  "/customers/addresses",
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const addresses = await CustomerService.getAddresses(req.customerId!);
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: addresses, meta: { requestId: req.id } });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/customers/addresses",
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const input = CreateSavedAddressSchema.parse(req.body);
      const address = await CustomerService.addAddress(req.customerId!, input);
      res
        .status(201)
        .json({ success: true, data: address, meta: { requestId: req.id } });
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  "/customers/addresses/:id",
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const address = await CustomerService.updateAddress(
        req.customerId!,
        req.params.id as string,
        req.body,
      );
      res.json({ success: true, data: address, meta: { requestId: req.id } });
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  "/customers/addresses/:id",
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const result = await CustomerService.deleteAddress(
        req.customerId!,
        req.params.id as string,
      );
      res.json({ success: true, data: result, meta: { requestId: req.id } });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/customers/addresses/:id/default",
  requireCustomerAuth,
  async (req, res, next) => {
    try {
      const address = await CustomerService.setDefaultAddress(
        req.customerId!,
        req.params.id as string,
      );
      res.json({ success: true, data: address, meta: { requestId: req.id } });
    } catch (error) {
      next(error);
    }
  },
);

router.get("/customers/sync", requireCustomerAuth, async (req, res, next) => {
  try {
    const synced = await CustomerService.getSyncedState(req.customerId!);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: synced, meta: { requestId: req.id } });
  } catch (error) {
    next(error);
  }
});

router.post("/customers/sync", requireCustomerAuth, async (req, res, next) => {
  try {
    const synced = await CustomerService.syncCartAndWishlist(
      req.customerId!,
      req.body || {},
    );
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: synced, meta: { requestId: req.id } });
  } catch (error) {
    next(error);
  }
});

router.post("/delivery/quote", async (req, res, next) => {
  try {
    const input = DeliveryRequestSchema.parse(req.body);
    res.json({
      success: true,
      data: await DeliveryService.quote(input),
      meta: { requestId: req.id },
    });
  } catch (error) {
    next(error);
  }
});

// -------------------------------------------------------------
// 1. CATALOG & SEARCH
// -------------------------------------------------------------

router.get("/products", async (req, res, next) => {
  try {
    const filters = ProductFilterSchema.parse(req.query);
    const result = await CatalogService.getProducts(filters);
    res.json({
      success: true,
      data: result.items.map(storefrontProduct),
      meta: { pagination: result.pagination, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/products/:slug", async (req, res, next) => {
  try {
    const result = await CatalogService.getProductBySlug(req.params.slug);
    if (!result) {
      res.status(404).json({
        success: false,
        error: { code: "NOT_FOUND", message: "Product not found" },
      });
      return;
    }
    res.json({
      success: true,
      data: { product: storefrontProduct(result.product) },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/search/popular", async (_req, res, next) => {
  try { res.json({ success: true, data: await SearchService.getPopularSearches() }); }
  catch (err) { next(err); }
});
router.post("/search/record", rateLimit({ windowMs: 60_000, limit: 20 }), async (req, res, next) => {
  try { await SearchService.recordSearch(req.body?.term); res.json({ success: true, data: { recorded: true } }); }
  catch (err) { next(err); }
});
router.get("/search", async (req, res, next) => {
  try {
    const q = (req.query.q as string) || "";
    const family = req.query.family as string | undefined;
    const accord = req.query.accord as string | undefined;
    const note = req.query.note as string | undefined;
    const gender = req.query.gender as string | undefined;
    const results = await SearchService.searchCatalog(q, {
      family,
      accord,
      note,
      gender,
    });
    res.json({
      success: true,
      data: results,
      meta: { count: results.length, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/brands", async (req, res, next) => {
  try {
    const brands = await CatalogService.getBrands();
    res.json({ success: true, data: brands, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/brands/:slug", async (req, res, next) => {
  try {
    const brand = await CatalogService.getBrandBySlug(req.params.slug);
    if (!brand) {
      res.status(404).json({
        success: false,
        error: { code: "BRAND_NOT_FOUND", message: "Brand not found" },
      });
      return;
    }
    res.json({ success: true, data: brand, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/scent-families", async (req, res, next) => {
  try {
    const families = await CatalogService.getScentFamilies();
    res.json({ success: true, data: families, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// Dedicated Scent Profiles Discovery
router.get("/scent-profiles", async (req, res, next) => {
  try {
    const profiles = await CatalogService.getScentProfiles();
    res.json({ success: true, data: profiles, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/scent-profiles/:slug", async (req, res, next) => {
  try {
    const result = await CatalogService.getScentProfileBySlug(req.params.slug);
    if (!result)
      throw new ApiError(
        404,
        "SCENT_PROFILE_NOT_FOUND",
        "Scent profile not found",
      );
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// Dedicated Notes Discovery
router.get("/notes", async (req, res, next) => {
  try {
    const query = NoteFilterQuerySchema.parse(req.query);
    const result = await NotesService.getNotes(query);
    res.json({
      success: true,
      data: result.items,
      meta: { pagination: result.pagination, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/notes/:slug", async (req, res, next) => {
  try {
    const result = await NotesService.getNoteBySlug(req.params.slug);
    if (!result) {
      res.status(404).json({
        success: false,
        error: {
          code: "NOTE_NOT_FOUND",
          message: "Fragrance note not found",
        },
      });
      return;
    }
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/notes/:slug/products", async (req, res, next) => {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const sort = (req.query.sort as string) || "featured";
    const result = await NotesService.getPerfumesByNoteSlug(req.params.slug, {
      page,
      limit,
      sort,
    });
    if (!result) {
      res.status(404).json({
        success: false,
        error: {
          code: "NOTE_NOT_FOUND",
          message: "Fragrance note not found",
        },
      });
      return;
    }
    res.json({
      success: true,
      data: result,
      meta: { pagination: result.pagination, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 2. MARKETS & MULTI-COUNTRY ECONOMICS
// -------------------------------------------------------------

router.get("/markets", async (req, res, next) => {
  try {
    const markets = await marketService.getMarkets();
    res.json({ success: true, data: markets, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post("/markets/calculate", async (req, res, next) => {
  try {
    const { marketCode, items, discountAmount, paymentMethod } = req.body;
    const outcome = await marketService.calculateMarketTotals({
      marketCode: marketCode || "AE",
      items,
      discountAmount,
      paymentMethod,
    });
    res.json({ success: true, data: outcome, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 3. CART & CHECKOUT
// -------------------------------------------------------------

router.get("/cart", requireGuestSession, async (req, res, next) => {
  try {
    const cart = req.customerId
      ? await CartService.getOrCreateCart(req.guestSessionId!, req.customerId)
      : await CartService.getOrCreateCart(req.guestSessionId!);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: cart, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post("/cart/items", requireGuestSession, async (req, res, next) => {
  try {
    const body = AddToCartInputSchema.parse(req.body);
    const cart = await CartService.addItem({
      ...body,
      guestSessionId: req.guestSessionId!,
      customerId: req.customerId,
    });
    res.json({ success: true, data: cart, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.patch(
  "/cart/items/:itemId",
  requireGuestSession,
  async (req, res, next) => {
    try {
      const { quantity } = z
        .object({ quantity: z.number().int().min(0).max(99) })
        .parse(req.body);
      await CartService.updateItem(
        z.string().uuid().parse(req.params.itemId),
        quantity,
        req.guestSessionId!,
        req.customerId,
      );
      res.json({
        success: true,
        data: { updated: true },
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post("/checkout", requireGuestSession, async (req, res, next) => {
  try {
    const payload = CheckoutPayloadSchema.parse(req.body);
    await assertCartOwner(payload.cartId, req.guestSessionId!, req.customerId);
    await PaymentService.assertMethodAvailableAsync(payload.paymentMethod, {
      country: payload.shippingAddress.country,
      stateOrEmirate: payload.shippingAddress.stateOrEmirate,
      deliveryServiceId: payload.deliveryServiceId,
    });
    const order = await CheckoutService.processCheckout(
      payload,
      req.guestSessionId!,
      req.customerId,
    );
    const { cookieHeader, orderAccessToken } =
      GuestOrderAccessService.buildOrderAccessSetCookie(req.headers.cookie, {
        orderId: order.id,
        orderNumber: order.orderNumber,
        epoch: (order as any).guestAccessEpoch ?? 1,
        mode: "CHECKOUT_SESSION",
      });
    res.setHeader("Cache-Control", "no-store, private");
    res.append("Set-Cookie", cookieHeader);
    if (!req.customerId && req.headers["x-storefront-session"]) {
      res.append(
        "Set-Cookie",
        GuestOrderAccessService.buildGuestSessionSetCookie(String(req.headers["x-storefront-session"])),
      );
    }
    res.status(201).json({
      success: true,
      data: {
        ...storefrontCheckoutOrder(order),
        orderAccessToken,
      },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/orders/:id", requireGuestSession, async (req, res, next) => {
  try {
    const orderId = z.string().uuid().parse(req.params.id);
    await assertOrderOwner(orderId, req.guestSessionId!, req.customerId);
    const order = await CheckoutService.getOrderById(orderId);
    res.setHeader("Cache-Control", "no-store");
    if (!order) {
      res.status(404).json({
        success: false,
        error: { code: "ORDER_NOT_FOUND", message: "Order not found" },
      });
      return;
    }
    res.json({
      success: true,
      data: storefrontOrder(order),
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/orders", async (req, res, next) => {
  try {
    const headerToken =
      (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
      (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
    const verifiedHeader = headerToken ? verifyStorefrontToken(headerToken) : null;
    const guestCookie = req.headers.cookie;
    const authorizedIds = GuestOrderAccessService.extractAuthorizedOrderIdsFromCookies(
      guestCookie,
      req.headers["x-order-access"] as string | undefined,
    );
    if (!verifiedHeader && authorizedIds.length === 0) {
      throw new ApiError(401, "SESSION_REQUIRED", "A storefront session is required");
    }
    const orders = await CheckoutService.getSessionOrders(
      verifiedHeader?.guestSessionId || "",
      verifiedHeader?.customerId,
      authorizedIds,
    );
    res.setHeader("Cache-Control", "no-store, private");
    res.json({
      success: true,
      data: orders.map(storefrontOrder),
      meta: { requestId: req.id },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/orders/recovery/request", loginLimiter, async (req, res, next) => {
  try {
    const input = GuestRecoveryRequestSchema.parse(req.body);
    await GuestOrderAccessService.requestRecoveryChallenge({
      orderNumber: input.orderNumber,
      email: input.email,
      locale: input.locale,
      ipAddress: req.ip,
      dispatchEmail: async (ctx) => {
        await NotificationService.enqueueAndDispatch({
          eventType: "GUEST_ORDER_ACCESS_VERIFICATION",
          eventKey: `guest-recovery:${ctx.orderId}:${Date.now()}`,
          context: {
            orderId: ctx.orderId,
            orderNumber: ctx.orderNumber,
            customerId: ctx.customerId,
            recipientEmail: ctx.recipientEmail,
            customerName: ctx.customerName,
            otpCode: ctx.otpCode,
            magicLinkUrl: ctx.magicLinkUrl,
            expiryMinutes: ctx.expiryMinutes,
            locale: ctx.locale,
          },
        });
      },
    });
    res.setHeader("Cache-Control", "no-store");
    res.json({
      success: true,
      data: {
        accepted: true,
        message:
          "If an order matching those details exists, a 6-digit verification code and access link have been sent to your email.",
      },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/orders/recovery/verify", loginLimiter, async (req, res, next) => {
  try {
    const parsed = GuestRecoveryVerifySchema.parse(req.body);
    const grant =
      "otp" in parsed
        ? await GuestOrderAccessService.verifyRecoveryOtp(parsed)
        : await GuestOrderAccessService.exchangeAccessOrMagicToken({ token: parsed.token });

    const { cookieHeader, orderAccessToken } =
      GuestOrderAccessService.buildOrderAccessSetCookie(req.headers.cookie, grant);
    const order = await CheckoutService.getOrderByNumber(grant.orderNumber);
    const enriched = order
      ? await CheckoutService.enrichOrderForStorefront(order, { accessMode: grant.mode })
      : null;

    res.setHeader("Cache-Control", "no-store, private");
    res.append("Set-Cookie", cookieHeader);
    res.json({
      success: true,
      data: {
        verified: true,
        orderNumber: grant.orderNumber,
        orderAccessToken,
        order: enriched,
      },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/orders/recovery/exchange", sessionLimiter, async (req, res, next) => {
  try {
    const parsed = GuestOrderLinkExchangeSchema.parse(req.body);
    const grant = await GuestOrderAccessService.exchangeAccessOrMagicToken(parsed);
    const { cookieHeader, orderAccessToken } =
      GuestOrderAccessService.buildOrderAccessSetCookie(req.headers.cookie, grant);
    const order = await CheckoutService.getOrderByNumber(grant.orderNumber);
    const enriched = order
      ? await CheckoutService.enrichOrderForStorefront(order, { accessMode: grant.mode })
      : null;

    res.setHeader("Cache-Control", "no-store, private");
    res.append("Set-Cookie", cookieHeader);
    res.json({
      success: true,
      data: {
        verified: true,
        orderNumber: grant.orderNumber,
        orderAccessToken,
        order: enriched,
      },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/orders/:orderNumber/documents", async (req, res, next) => {
  try {
    const orderNum = z.string().min(1).max(80).parse(req.params.orderNumber);
    const headerToken =
      (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
      (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
    const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
    const orderAccessHeader = req.headers["x-order-access"] as string | undefined;
    const trackToken = typeof req.query.token === "string" ? req.query.token : typeof req.query.access === "string" ? req.query.access : null;

    const authorizedIds = GuestOrderAccessService.extractAuthorizedOrderIdsFromCookies(
      req.headers.cookie,
      orderAccessHeader,
    );
    if (!authClaims && authorizedIds.length === 0 && !trackToken) {
      throw new ApiError(401, "SESSION_REQUIRED", "Order authorization is required");
    }

    const order = await CheckoutService.getOrderByNumber(orderNum);
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

    const authz = await GuestOrderAccessService.authorizeOrderActor({
      order,
      customerId: authClaims?.customerId,
      guestSessionId: authClaims?.guestSessionId,
      cookieHeader: req.headers.cookie,
      orderAccessHeader,
      trackToken,
    });
    if (!authz.authorized) {
      if (authz.failureReason === "EXPIRED") {
        throw new ApiError(401, "ORDER_LINK_EXPIRED", "Order access link has expired.");
      }
      if (authz.failureReason === "REVOKED") {
        throw new ApiError(401, "ORDER_LINK_REVOKED", "Order access link is no longer active.");
      }
      throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const [documents, compliance] = await Promise.all([
      BillingDocumentService.listOrderDocuments(order.id).catch(() => []),
      BillingDocumentService.getComplianceStatus().catch(() => null),
    ]);
    res.setHeader("Cache-Control", "no-store, private");
    res.json({ success: true, data: { documents, compliance } });
  } catch (err) {
    next(err);
  }
});

router.get("/orders/:orderNumber/documents/:docId/pdf", async (req, res, next) => {
  try {
    const orderNum = z.string().min(1).max(80).parse(req.params.orderNumber);
    const docId = z.string().uuid().parse(req.params.docId);
    const headerToken =
      (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
      (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
    const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
    const orderAccessHeader = req.headers["x-order-access"] as string | undefined;
    const trackToken = typeof req.query.token === "string" ? req.query.token : typeof req.query.access === "string" ? req.query.access : null;

    const authorizedIds = GuestOrderAccessService.extractAuthorizedOrderIdsFromCookies(
      req.headers.cookie,
      orderAccessHeader,
    );
    if (!authClaims && authorizedIds.length === 0 && !trackToken) {
      throw new ApiError(401, "SESSION_REQUIRED", "Order authorization is required");
    }

    const order = await CheckoutService.getOrderByNumber(orderNum);
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

    const authz = await GuestOrderAccessService.authorizeOrderActor({
      order,
      customerId: authClaims?.customerId,
      guestSessionId: authClaims?.guestSessionId,
      cookieHeader: req.headers.cookie,
      orderAccessHeader,
      trackToken,
    });
    if (!authz.authorized) {
      if (authz.failureReason === "EXPIRED") {
        throw new ApiError(401, "ORDER_LINK_EXPIRED", "Order access link has expired.");
      }
      if (authz.failureReason === "REVOKED") {
        throw new ApiError(401, "ORDER_LINK_REVOKED", "Order access link is no longer active.");
      }
      throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const pdf = await BillingDocumentService.getDocumentPdf(docId, order.id);
    const download = req.query.download === "1" || req.query.download === "true";
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Disposition",
      `${download ? "attachment" : "inline"}; filename="${pdf.filename}"`,
    );
    if (pdf.doc.pdfSha256) {
      res.setHeader("ETag", `"${pdf.doc.pdfSha256}"`);
    }
    res.send(pdf.buffer);
  } catch (err) {
    next(err);
  }
});

router.get("/orders/:orderNumber/receipt", async (req, res, next) => {
  try {
    const orderNum = z.string().min(1).max(80).parse(req.params.orderNumber);
    const headerToken =
      (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
      (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
    const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
    const orderAccessHeader = req.headers["x-order-access"] as string | undefined;
    const trackToken = typeof req.query.token === "string" ? req.query.token : typeof req.query.access === "string" ? req.query.access : null;

    const authorizedIds = GuestOrderAccessService.extractAuthorizedOrderIdsFromCookies(
      req.headers.cookie,
      orderAccessHeader,
    );
    if (!authClaims && authorizedIds.length === 0 && !trackToken) {
      throw new ApiError(401, "SESSION_REQUIRED", "Order authorization is required");
    }

    const order = await CheckoutService.getOrderByNumber(orderNum);
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");

    const authz = await GuestOrderAccessService.authorizeOrderActor({
      order,
      customerId: authClaims?.customerId,
      guestSessionId: authClaims?.guestSessionId,
      cookieHeader: req.headers.cookie,
      orderAccessHeader,
      trackToken,
    });
    if (!authz.authorized) {
      if (authz.failureReason === "EXPIRED") {
        throw new ApiError(401, "ORDER_LINK_EXPIRED", "Order access link has expired.");
      }
      throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const [enriched, policy] = await Promise.all([
      CheckoutService.enrichOrderForStorefront(order, { accessMode: authz.mode }),
      SettingsService.getPolicySettings(),
    ]);
    const locale = req.query.locale === "ar" ? "ar" : "en";
    const download = req.query.download === "1" || req.query.download === "true";
    const wantsHtml = req.query.format === "html";
    const isCheckOnly = req.query.check === "1" || req.query.check === "true";

    res.setHeader("Cache-Control", "no-store, private");
    if (isCheckOnly) {
      const paymentStatus = String(
        enriched?.paymentStatus || enriched?.payments?.[0]?.status || "INITIATED",
      ).toUpperCase();
      const isPaid =
        paymentStatus === "CAPTURED" ||
        paymentStatus === "PARTIALLY_REFUNDED" ||
        paymentStatus === "REFUNDED" ||
        ["PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "REFUNDED"].includes(
          String(enriched?.status || "").toUpperCase(),
        );
      const cleanNum = String(order.orderNumber || "ORDER").replace(/[^A-Za-z0-9_-]/g, "");
      res.json({
        success: true,
        data: {
          available: true,
          isPaid,
          documentKind: isPaid ? "PAYMENT_RECEIPT" : "ORDER_SUMMARY",
          filename: isPaid
            ? `Muschio-Receipt-${cleanNum}.pdf`
            : `Muschio-Order-Summary-${cleanNum}.pdf`,
        },
      });
      return;
    }

    if (!wantsHtml) {
      const pdf = await BillingDocumentService.renderOrderReceiptPdf({
        order: enriched,
        policy,
        locale,
      });
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${pdf.filename}"`,
      );
      res.setHeader("ETag", `"${pdf.sha256}"`);
      res.send(pdf.buffer);
      return;
    }

    const html = GuestOrderAccessService.renderReceiptHtml({ order: enriched, policy, locale });
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (download) {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="Muschio-Receipt-${order.orderNumber.replace(/[^A-Za-z0-9_-]/g, "")}.html"`,
      );
    }
    res.send(html);
  } catch (err) {
    next(err);
  }
});

router.get("/orders/lookup/:orderNumber", async (req, res, next) => {
  try {
    const headerToken =
      (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
      (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
    const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
    const orderAccessHeader = req.headers["x-order-access"] as string | undefined;
    const trackToken = typeof req.query.token === "string" ? req.query.token : typeof req.query.access === "string" ? req.query.access : null;

    const authorizedCookieIds = GuestOrderAccessService.extractAuthorizedOrderIdsFromCookies(
      req.headers.cookie,
      orderAccessHeader,
    );
    if (!authClaims && authorizedCookieIds.length === 0 && !trackToken) {
      throw new ApiError(401, "SESSION_REQUIRED", "A storefront session is required");
    }

    const order = await CheckoutService.getOrderByNumber(
      z.string().min(1).max(80).parse(req.params.orderNumber),
    );
    if (!order) {
      res.status(404).json({
        success: false,
        error: { code: "ORDER_NOT_FOUND", message: "Order not found" },
      });
      return;
    }

    const trackingTokenOk = NotificationService.verifyGuestTrackToken(trackToken, order);
    let accessMode = trackingTokenOk ? "EMAIL_LINK" : undefined;

    if (!trackingTokenOk) {
      const authz = await GuestOrderAccessService.authorizeOrderActor({
        order,
        customerId: authClaims?.customerId,
        guestSessionId: authClaims?.guestSessionId,
        cookieHeader: req.headers.cookie,
        orderAccessHeader,
        trackToken,
      });
      if (!authz.authorized) {
        if (authz.failureReason === "EXPIRED") {
          throw new ApiError(401, "ORDER_LINK_EXPIRED", "Order access link has expired.");
        }
        if (authz.failureReason === "REVOKED") {
          throw new ApiError(401, "ORDER_LINK_REVOKED", "Order access link is no longer active.");
        }
        if (authClaims?.guestSessionId || authClaims?.customerId) {
          await assertOrderOwner(order.id, authClaims.guestSessionId || "", authClaims.customerId);
        } else {
          throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
        }
      } else {
        accessMode = authz.mode;
      }
    }

    if (trackingTokenOk || accessMode === "CHECKOUT_SESSION") {
      const { cookieHeader } = GuestOrderAccessService.buildOrderAccessSetCookie(
        req.headers.cookie,
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          epoch: (order as any).guestAccessEpoch ?? 1,
          mode: (accessMode as any) || "EMAIL_LINK",
        },
      );
      res.append("Set-Cookie", cookieHeader);
    }

    const dataPayload = (prisma as any).businessEvent?.findMany
      ? await CheckoutService.enrichOrderForStorefront(order, { accessMode })
      : storefrontOrder(order);

    res.setHeader("Cache-Control", "no-store, private");
    res.json({
      success: true,
      data: dataPayload,
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 4. PAYMENTS & WEBHOOKS
// -------------------------------------------------------------

router.get("/payments/availability", async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const subtotalNum = req.query.subtotal ? Number(req.query.subtotal) : undefined;
    const availability = await PaymentService.getEffectiveAvailability({
      country: typeof req.query.country === "string" ? req.query.country : undefined,
      stateOrEmirate: typeof req.query.emirate === "string" ? req.query.emirate : undefined,
      subtotalAed: Number.isFinite(subtotalNum) ? subtotalNum : undefined,
      deliveryServiceId: typeof req.query.deliveryServiceId === "string" ? req.query.deliveryServiceId : undefined,
    });
    const { internalReasons: _internalReasons, ...publicAvailability } = availability;
    res.json({
      success: true,
      data: {
        ...publicAvailability,
        methods: publicAvailability.methods,
        stripeConfigured: publicAvailability.stripeOperational,
      },
    });
  } catch (err) {
    next(err);
  }
});
router.post(
  "/payments/session",
  async (req, res, next) => {
    try {
      const headerToken =
        (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
        (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
      const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
      const orderAccessHeader = req.headers["x-order-access"] as string | undefined;
      const authorizedCookieIds = GuestOrderAccessService.extractAuthorizedOrderIdsFromCookies(
        req.headers.cookie,
        orderAccessHeader,
      );
      if (!authClaims && authorizedCookieIds.length === 0) {
        throw new ApiError(401, "SESSION_REQUIRED", "A storefront session is required");
      }

      const body = PaymentSessionRequestSchema.parse(req.body);
      if (authorizedCookieIds.includes(body.orderId)) {
        const ord = await CheckoutService.getOrderById(body.orderId);
        if (!ord) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
        const authz = await GuestOrderAccessService.authorizeOrderActor({
          order: ord,
          customerId: authClaims?.customerId,
          guestSessionId: authClaims?.guestSessionId,
          cookieHeader: req.headers.cookie,
          orderAccessHeader,
        });
        if (!authz.authorized) {
          throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
        }
      } else {
        await assertOrderOwner(body.orderId, authClaims?.guestSessionId || "", authClaims?.customerId);
      }

      const session = await PaymentService.initiatePayment(body);
      const ord = await CheckoutService.getOrderById(body.orderId);
      if (ord) {
        const { cookieHeader } = GuestOrderAccessService.buildOrderAccessSetCookie(
          req.headers.cookie,
          {
            orderId: ord.id,
            orderNumber: ord.orderNumber,
            epoch: (ord as any).guestAccessEpoch ?? 1,
            mode: "CHECKOUT_SESSION",
          },
        );
        res.append("Set-Cookie", cookieHeader);
      }
      res.setHeader("Cache-Control", "no-store, private");
      res.json({ success: true, data: session, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post("/payments/verify-session", async (req, res, next) => {
  try {
    const sessionId =
      typeof req.body?.sessionId === "string"
        ? req.body.sessionId
        : typeof req.query.session_id === "string"
          ? req.query.session_id
          : "";
    if (!sessionId) {
      throw new ApiError(400, "INVALID_INPUT", "sessionId is required");
    }
    const verifyRes = await PaymentService.verifyPaymentSession(sessionId);
    if (verifyRes.order) {
      const { cookieHeader, orderAccessToken } = GuestOrderAccessService.buildOrderAccessSetCookie(
        req.headers.cookie,
        {
          orderId: verifyRes.order.id,
          orderNumber: verifyRes.order.orderNumber,
          epoch: (verifyRes.order as any).guestAccessEpoch ?? 1,
          mode: "STRIPE_SESSION",
        },
      );
      res.append("Set-Cookie", cookieHeader);
      res.setHeader("Cache-Control", "no-store, private");
      const enriched = await CheckoutService.enrichOrderForStorefront(verifyRes.order, {
        accessMode: "STRIPE_SESSION",
      });
      res.json({
        success: true,
        data: {
          paid: Boolean(verifyRes.paid),
          paymentState: verifyRes.paid
            ? "PAID"
            : (verifyRes as any).sessionStatus === "expired"
              ? "EXPIRED"
              : "PROCESSING",
          status: verifyRes.paid ? "PAID" : verifyRes.status || "UNPAID",
          orderAccessToken,
          order: enriched,
        },
        meta: { requestId: req.id },
      });
      return;
    }
    res.setHeader("Cache-Control", "no-store, private");
    res.json({
      success: true,
      data: { paid: false, paymentState: "PROCESSING", status: verifyRes.status || "UNPAID" },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/webhooks/payments", async (_req, _res, next) => {
  next(
    new ApiError(
      410,
      "WEBHOOK_DISABLED",
      "Use the provider-specific verified webhook endpoint",
    ),
  );
});
router.post("/webhooks/stripe", async (req, res, next) => {
  try {
    const result = await PaymentService.handleStripeWebhook(
      req.rawBody,
      req.headers["stripe-signature"],
    );
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 5. INVENTORY LEDGER & WAREHOUSING
// -------------------------------------------------------------

router.get("/inventory/ledger", requireAdminAuth, async (req, res, next) => {
  try {
    const variantId = req.query.variantId as string | undefined;
    const history = await InventoryService.getStockLedgerHistory(variantId);
    res.json({ success: true, data: history, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/inventory/allocate-tester",
  requireAdminAuth,
  requireRoles([AdminRole.INVENTORY_MANAGER]),
  async (req, res, next) => {
    try {
      const { variantId, warehouseId, quantity, reason } = req.body;
      const result = await InventoryService.allocateTesterStock({
        variantId,
        warehouseId,
        quantity: Number(quantity),
        reason,
      });
      res.json({ success: true, data: result, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// -------------------------------------------------------------
// 6. PURCHASING & GOODS RECEIPTS
// -------------------------------------------------------------

router.get(
  "/purchasing/suppliers",
  requireAdminAuth,
  async (req, res, next) => {
    try {
      const suppliers = await PurchasingService.getSuppliers();
      res.json({ success: true, data: suppliers, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/purchasing/orders",
  requireAdminAuth,
  requireRoles([AdminRole.INVENTORY_MANAGER]),
  async (req, res, next) => {
    try {
      const po = await PurchasingService.createPurchaseOrder(req.body);
      res
        .status(201)
        .json({ success: true, data: po, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/purchasing/receive-grn",
  requireAdminAuth,
  requireRoles([AdminRole.INVENTORY_MANAGER]),
  async (req, res, next) => {
    try {
      const grn = await PurchasingService.receiveGoodsReceipt(req.body);
      res
        .status(201)
        .json({ success: true, data: grn, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// -------------------------------------------------------------
// 7. FULFILLMENT & SHIPMENTS
// -------------------------------------------------------------

router.post(
  "/fulfillments",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const fulfillment = await FulfillmentService.createFulfillment(req.body);
      res.status(201).json({
        success: true,
        data: fulfillment,
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/fulfillments/dispatch",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const shipment = await FulfillmentService.dispatchShipment(req.body);
      res.json({ success: true, data: shipment, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/orders/:id/fulfillments",
  requireGuestSession,
  async (req, res, next) => {
    try {
      const orderId = z.string().uuid().parse(req.params.id);
      await assertOrderOwner(orderId, req.guestSessionId!);
      const fulfillments =
        await FulfillmentService.getOrderFulfillments(orderId);
      res.setHeader("Cache-Control", "no-store");
      res.json({
        success: true,
        data: fulfillments,
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// -------------------------------------------------------------
// 8. RETURNS & INSPECTION STATION
// -------------------------------------------------------------

router.post(
  "/returns",
  sessionLimiter,
  async (req, res, next) => {
    try {
      if (
        !isTrustedMutationOrigin({
          origin: req.headers.origin as string | undefined,
          referer: req.headers.referer as string | undefined,
          host: req.headers.host as string | undefined,
        })
      ) {
        throw new ApiError(403, "CSRF_REJECTED", "Cross-origin state mutation blocked");
      }

      const headerToken =
        (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
        (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
      const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
      const orderAccessHeader = req.headers["x-order-access"] as string | undefined;

      let resolvedOrderId = req.body?.orderId ? String(req.body.orderId).trim() : "";
      if (!resolvedOrderId && req.body?.orderNumber) {
        const found = await CheckoutService.getOrderByNumber(String(req.body.orderNumber));
        if (found) resolvedOrderId = found.id;
      }
      if (!resolvedOrderId) {
        throw new ApiError(400, "MISSING_ORDER_ID", "orderId or orderNumber is required");
      }

      const order = await prisma.order.findUnique({
        where: { id: resolvedOrderId },
        include: { customer: true },
      });
      if (!order) {
        throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      }

      const authz = await GuestOrderAccessService.authorizeOrderActor({
        order,
        customerId: authClaims?.customerId,
        guestSessionId: authClaims?.guestSessionId,
        cookieHeader: req.headers.cookie,
        orderAccessHeader,
        trackToken: req.body?.token,
      });
      if (!authz.authorized) {
        throw new ApiError(401, "SESSION_REQUIRED", "Order ownership verification is required before submitting a return");
      }

      const returnReq = await ReturnsService.requestReturn({
        orderId: order.id,
        customerId: authClaims?.customerId || undefined,
        guestSessionId: authClaims?.guestSessionId || undefined,
        ownershipVerifiedByGrant: true,
        reason: req.body?.reason || "Return request",
        requestedAction: req.body?.requestedAction || "REFUND",
        notes: req.body?.notes,
        evidenceImages: req.body?.evidenceImages,
        items: req.body?.items || [],
      });

      const fullOrder = await CheckoutService.getOrderById(order.id).catch(() => null);
      if (fullOrder) {
        await NotificationService.notifyOrderEvent({
          eventType: "RETURN_REQUESTED",
          eventKey: `return:${returnReq.id}:requested`,
          order: fullOrder,
          extra: {
            returnRequestId: returnReq.id,
            returnNumber: returnReq.returnNumber,
            reason: req.body?.reason || null,
          },
        }).catch(() => null);
      }

      res.setHeader("Cache-Control", "no-store");
      res.status(201).json({ success: true, data: returnReq, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/returns/request",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const returnReq = await ReturnsService.requestReturn({
        ...req.body,
        ownershipVerifiedByAdmin: true,
      });
      res
        .status(201)
        .json({ success: true, data: returnReq, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/admin/returns", requireAdminAuth, async (req, res, next) => {
  try {
    const returns = await ReturnsService.getReturnRequests(
      req.query.status as string,
    );
    res.json({ success: true, data: returns, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/admin/returns/inspect",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const inspection = await ReturnsService.inspectReturnItem({
        ...req.body,
        inspectedBy: req.admin?.email || "Senior Warehouse Lead",
      });
      res.json({
        success: true,
        data: inspection,
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// -------------------------------------------------------------
// 9. REVIEWS & VERIFIED BUYER FEEDBACK
// -------------------------------------------------------------

router.post("/reviews", requireCustomerAuth, async (req, res, next) => {
  try {
    const input = CreateReviewInputSchema.parse(req.body);
    const review = await ReviewsService.submitReview({
      ...input,
      customerId: req.customerId!,
      orderItemId: input.orderItemId || undefined,
    });
    res
      .status(201)
      .json({ success: true, data: review, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});
router.post(
  "/admin/reviews",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const input = CreateReviewInputSchema.parse(req.body);
      const customerId = z.string().uuid().parse(req.body.customerId);
      const review = await ReviewsService.submitReview({
        ...input,
        customerId,
        orderItemId: input.orderItemId || undefined,
      });
      res
        .status(201)
        .json({ success: true, data: review, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/reviews/product/:productId", async (req, res, next) => {
  try {
    const reviews = await ReviewsService.getProductReviews(
      req.params.productId,
    );
    res.json({ success: true, data: reviews, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 10. CONTENT GRAPH & SEO DOSSIERS
// -------------------------------------------------------------

router.get("/content/nodes", async (req, res, next) => {
  try {
    const nodes = await ContentService.getContentNodes(req.query.type as any);
    res.json({ success: true, data: nodes, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/content/nodes/:slug", async (req, res, next) => {
  try {
    const node = await ContentService.getContentNodeBySlug(req.params.slug);
    if (!node) {
      res.status(404).json({
        success: false,
        error: {
          code: "CONTENT_NOT_FOUND",
          message: "Content node not found",
        },
      });
      return;
    }
    res.json({ success: true, data: node, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 11. AI SCENT DISCOVERY & DISCOVERY SETS
// -------------------------------------------------------------

router.post("/ai/scent-discovery", async (req, res, next) => {
  try {
    const body = AIScentConsultationInputSchema.parse(req.body);
    const result = await AIScentDiscoveryService.consult(body);
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/discovery-sets/offer", async (req, res, next) => {
  try {
    const offer = await DiscoverySetService.getDiscoverySetOffer();
    res.json({ success: true, data: offer, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/discovery-sets/samples", async (req, res, next) => {
  try {
    const samples = await DiscoverySetService.getAvailableSampleVials();
    res.json({ success: true, data: samples, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post("/discovery-sets/validate", async (req, res, next) => {
  try {
    const { variantIds } = req.body;
    const result = await DiscoverySetService.validateCustomSet(variantIds);
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 12. EDITORIAL JOURNAL
// -------------------------------------------------------------

router.get("/blog", async (req, res, next) => {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const result = await JournalService.getPosts(page, limit);
    res.json({
      success: true,
      data: result.items,
      meta: { pagination: result.pagination, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/blog/:slug", async (req, res, next) => {
  try {
    const post = await JournalService.getPostBySlug(req.params.slug);
    if (!post) {
      res.status(404).json({
        success: false,
        error: { code: "POST_NOT_FOUND", message: "Article not found" },
      });
      return;
    }
    res.json({ success: true, data: post, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// -------------------------------------------------------------
// 13. ADMIN OPERATIONS & DASHBOARD (RBAC)
// -------------------------------------------------------------

router.post("/admin/auth/login", loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const ip = req.ip || req.socket.remoteAddress;
    const ua = (req.headers["user-agent"] as string) || undefined;
    const result = await AdminService.login(email, password, ip, ua);
    res.json({ success: true, data: result, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/admin/dashboard", requireAdminAuth, async (req, res, next) => {
  try {
    const metrics = await AdminService.getDashboardMetrics();
    res.json({ success: true, data: metrics, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get("/admin/counts", requireAdminAuth, async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await AdminService.getAdminCounts(),
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/admin/customers/search",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const email =
        typeof req.query.email === "string"
          ? req.query.email.trim().toLowerCase().slice(0, 254)
          : "";
      if (!email)
        throw new ApiError(400, "INVALID_INPUT", "Customer email is required");
      const customer = await CustomerAdminService.findCustomerByEmail(email);
      if (!customer)
        throw new ApiError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
      res.json({ success: true, data: customer, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/billing/compliance",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: await BillingDocumentService.getComplianceStatus() });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/orders/:id/documents",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const orderIdOrNum = String(req.params.id || "").trim();
      const order = await prisma.order.findFirst({
        where: { OR: [{ id: orderIdOrNum }, { orderNumber: orderIdOrNum }] },
        select: { id: true, orderNumber: true },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const [documents, compliance] = await Promise.all([
        BillingDocumentService.listOrderDocuments(order.id).catch(() => []),
        BillingDocumentService.getComplianceStatus().catch(() => null),
      ]);
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: { documents, compliance } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/orders/:id/documents/:docId/pdf",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const orderIdOrNum = String(req.params.id || "").trim();
      const docId = z.string().uuid().parse(req.params.docId);
      const order = await prisma.order.findFirst({
        where: { OR: [{ id: orderIdOrNum }, { orderNumber: orderIdOrNum }] },
        select: { id: true, orderNumber: true },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const pdf = await BillingDocumentService.getDocumentPdf(docId, order.id);
      const download = req.query.download === "1" || req.query.download === "true";
      res.setHeader("Cache-Control", "no-store, private");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader(
        "Content-Disposition",
        `${download ? "attachment" : "inline"}; filename="${pdf.filename}"`,
      );
      if (pdf.doc.pdfSha256) res.setHeader("ETag", `"${pdf.doc.pdfSha256}"`);
      res.send(pdf.buffer);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/orders/:id/documents/issue",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const orderIdOrNum = String(req.params.id || "").trim();
      const order = await prisma.order.findFirst({
        where: { OR: [{ id: orderIdOrNum }, { orderNumber: orderIdOrNum }] },
        include: { payments: { orderBy: { createdAt: "desc" } } },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const docType = String(req.body?.documentType || "ORDER_INVOICE").toUpperCase();
      const locale: "en" | "ar" =
        req.body?.locale === "ar"
          ? "ar"
          : req.body?.locale === "en"
            ? "en"
            : await NotificationService.resolveOrderLocale(order.id).catch(() => "en" as const);
      let result: any;
      if (docType === "PAYMENT_RECEIPT") {
        const captured = order.payments.find((p) => p.status === "CAPTURED");
        if (!captured) {
          throw new ApiError(409, "PAYMENT_NOT_CAPTURED", "A payment receipt can only be issued after payment capture.");
        }
        result = await BillingDocumentService.issuePaymentReceipt(order.id, captured.id, locale);
      } else {
        result = await BillingDocumentService.issueOrderInvoice(order.id, locale);
      }
      if (result.created && result.doc?.status === "ISSUED" && req.body?.sendEmail === true) {
        await NotificationService.notifyOrderEvent({
          eventType: "DOCUMENT_READY",
          eventKey: `document:${result.doc.id}:ready`,
          order,
          extra: {
            locale,
            documentId: result.doc.id,
            documentNumber: result.doc.documentNumber,
            documentType: result.doc.documentType,
          },
        }).catch(() => null);
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: { created: result.created, document: result.doc } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/orders/:id/customer-link",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const orderId = z.string().uuid().parse(req.params.id);
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        select: { id: true, orderNumber: true, guestEmail: true, guestAccessEpoch: true, customer: { select: { email: true } } },
      });
      if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
      const email = order.guestEmail || order.customer?.email;
      if (!email) throw new ApiError(409, "ORDER_EMAIL_MISSING", "This order has no email for secure access");
      const admin = (req as any).admin;
      const token = NotificationService.signGuestTrackToken(
        order.id,
        order.orderNumber,
        email,
        order.guestAccessEpoch ?? 1,
        72,
      );
      if (admin?.id && (prisma as any).auditLog?.create) {
        await prisma.auditLog.create({
          data: {
            adminUserId: admin.id,
            action: "ORDER_CUSTOMER_LINK_GENERATED",
            resourceType: "ORDER",
            resourceId: order.id,
            diff: { orderNumber: order.orderNumber, epoch: order.guestAccessEpoch ?? 1, ttlHours: 72 } as any,
          },
        }).catch(() => null);
      }
      res.setHeader("Cache-Control", "no-store");
      res.json({
        success: true,
        data: {
          orderNumber: order.orderNumber,
          token,
        },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/orders/:id/revoke-access",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const orderId = z.string().uuid().parse(req.params.id);
      const admin = (req as any).admin;
      const result = await GuestOrderAccessService.revokeOrderAccess(orderId, admin?.id);
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/customers",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const parsed = AdminCustomerListQuerySchema.safeParse(req.query);
      if (!parsed.success)
        throw new ApiError(
          400,
          "INVALID_INPUT",
          "Customer search filters are invalid",
        );
      res.json({
        success: true,
        data: await CustomerAdminService.listCustomers(parsed.data),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/customer-guests",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const parsed = AdminCustomerListQuerySchema.safeParse(req.query);
      if (!parsed.success)
        throw new ApiError(
          400,
          "INVALID_INPUT",
          "Guest search filters are invalid",
        );
      res.json({
        success: true,
        data: await CustomerAdminService.listGuestOrders(parsed.data),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/customers/:id",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const parsedId = AdminCustomerIdSchema.safeParse(req.params.id);
      if (!parsedId.success)
        throw new ApiError(400, "INVALID_INPUT", "Customer ID is invalid");
      const customer = await CustomerAdminService.getCustomer(parsedId.data);
      if (!customer)
        throw new ApiError(404, "CUSTOMER_NOT_FOUND", "Customer not found");
      res.json({ success: true, data: customer, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

const OutForDeliveryBodySchema = z.object({
  shipmentId: z.string().uuid().optional(),
  agentName: z.string().trim().min(1).max(100),
  agentPhone: z
    .string()
    .trim()
    .min(6)
    .max(30)
    .regex(/^[+\d\s\-()]+$/, "Enter a valid phone number"),
  vehicleInfo: z.string().trim().max(80).optional().nullable(),
  deliveryWindow: z.string().trim().max(80).optional().nullable(),
  note: z.string().trim().max(300).optional().nullable(),
});

router.post(
  "/admin/orders/:id/out-for-delivery",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const orderId = req.params.id as string;
      const body = OutForDeliveryBodySchema.parse(req.body || {});
      const result = await OrderLifecycleService.markOutForDelivery({
        orderId,
        shipmentId: body.shipmentId,
        agentName: body.agentName,
        agentPhone: body.agentPhone,
        vehicleInfo: body.vehicleInfo || null,
        deliveryWindow: body.deliveryWindow || null,
        note: body.note || null,
        actor: {
          type: "ADMIN",
          id: req.admin!.id,
          label: (req.admin as { name?: string | null; email: string }).name || req.admin!.email,
        },
      });

      const fullOrder = await CheckoutService.getOrderById(orderId).catch(() => result.order);
      const agentKey = `${result.shipment.deliveryAgentPhone || ""}:${result.shipment.deliveryAgentName || ""}:${result.shipment.deliveryWindow || ""}`
        .toLowerCase()
        .replace(/[^a-z0-9:+-]/g, "");

      let notification: unknown = null;
      if (result.isAgentChanged) {
        notification = await NotificationService.notifyOrderEvent({
          eventType: "OUT_FOR_DELIVERY",
          eventKey: `order:${orderId}:out_for_delivery:${result.shipment.id}:${agentKey}`,
          order: fullOrder,
          extra: {
            trackingNumber: result.shipment.trackingNumber,
            carrier: result.shipment.carrier,
            deliveryAgentName: result.shipment.deliveryAgentName,
            deliveryAgentPhone: result.shipment.deliveryAgentPhone,
            deliveryAgentVehicle: result.shipment.deliveryAgentVehicle,
            deliveryWindow: result.shipment.deliveryWindow,
            customerNote: body.note || null,
          },
        }).catch((err) => {
          console.error("[NotificationService] out_for_delivery dispatch failed:", err);
          return null;
        });
      }

      res.json({
        success: true,
        data: {
          shipment: result.shipment,
          event: result.event,
          notificationSent: result.isAgentChanged,
          notification,
        },
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/admin/orders/:id/status",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const { status } = req.body;
      const orderId = req.params.id as string;
      const updated = await AdminService.updateOrderStatus(
        orderId,
        status,
        req.admin!.id,
        {
          reason: typeof req.body?.reason === "string" ? req.body.reason : undefined,
          trackingNumber: typeof req.body?.trackingNumber === "string" ? req.body.trackingNumber : undefined,
          carrier: typeof req.body?.carrier === "string" ? req.body.carrier : undefined,
          actorLabel: (req.admin as { name?: string | null; email: string }).name || req.admin!.email,
        },
      );
      const statusEventMap: Record<string, "ORDER_PROCESSING" | "ORDER_DISPATCHED" | "ORDER_DELIVERED" | "ORDER_CANCELLED"> = {
        FULFILLING: "ORDER_PROCESSING",
        SHIPPED: "ORDER_DISPATCHED",
        DELIVERED: "ORDER_DELIVERED",
        CANCELLED: "ORDER_CANCELLED",
      };
      const notifEvent = statusEventMap[updated.status];
      if (notifEvent) {
        await NotificationService.notifyOrderEvent({
          eventType: notifEvent,
          eventKey: `order:${updated.id}:status:${updated.status}`,
          order: updated,
          extra: {
            reason: req.body?.reason || null,
            trackingNumber: req.body?.trackingNumber || null,
            carrier: req.body?.carrier || null,
          },
        }).catch((err) => console.error("[NotificationService] admin status dispatch failed:", err));
      }
      res.json({ success: true, data: updated, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// -------------------------------------------------------------
// 14. BANNERS, SLIDERS & HOMEPAGE CMS
// -------------------------------------------------------------

// Public: get active banners (storefront SSR fetch)
router.get("/content/banners", async (req, res, next) => {
  try {
    const slot = req.query.slot as BannerSlot | undefined;
    const banners = await BannerService.getActiveBanners(
      slot && Object.values(BannerSlot).includes(slot) ? slot : undefined,
    );
    res.json({
      success: true,
      data: banners,
      meta: { count: banners.length, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

// Public: get visible homepage sections (storefront SSR fetch)
router.get("/content/sections", async (req, res, next) => {
  try {
    const sections = await BannerService.getVisibleSections();
    res.json({
      success: true,
      data: sections,
      meta: { count: sections.length, requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

// Public: newsletter subscription & unsubscribe
router.post("/newsletter/subscribe", newsletterLimiter, async (req, res, next) => {
  try {
    const result = await NewsletterService.subscribe(req.body);
    if (result.status === "subscribed" && result.subscriber && !result.botDiscarded) {
      void NewsletterService.sendWelcomeEmail(result.subscriber).catch((err) =>
        console.warn("[Newsletter] Welcome email dispatch failed:", err),
      );
    }
    res.status(result.status === "subscribed" ? 201 : 200).json({
      success: true,
      data: result,
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.post("/newsletter/unsubscribe", newsletterLimiter, async (req, res, next) => {
  try {
    const result = await NewsletterService.unsubscribe(String(req.body?.email || ""));
    res.json({
      success: true,
      data: result,
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

// Admin: list & delete newsletter subscribers
router.get(
  "/admin/newsletter/subscribers",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const statusParam = typeof req.query.status === "string" ? req.query.status.toUpperCase() : "ALL";
      const status =
        statusParam === "ACTIVE" || statusParam === "UNSUBSCRIBED" ? statusParam : "ALL";
      const search = typeof req.query.search === "string" ? req.query.search : undefined;
      const summary = await NewsletterService.listSubscribers({ status, search });
      res.setHeader("Cache-Control", "no-store");
      res.json({
        success: true,
        data: summary,
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  "/admin/newsletter/subscribers/:email",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const result = await NewsletterService.deleteSubscriber(decodeURIComponent(String(req.params.email || "")));
      res.json({
        success: true,
        data: result,
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: list ALL banners (including inactive/scheduled)
router.get("/admin/banners", requireAdminAuth, async (req, res, next) => {
  try {
    const banners = await BannerService.getAllBanners();
    res.json({ success: true, data: banners, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// Shared hero design must be registered before the dynamic banner ID routes.
router.get("/admin/banners/hero-design", requireAdminAuth, async (req, res, next) => {
  try {
    res.json({ success: true, data: await BannerService.getGlobalHeroDesign(), meta: { requestId: req.id } });
  } catch (err) { next(err); }
});
router.post("/admin/banners/hero-design", requireAdminAuth, requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]), async (req, res, next) => {
  try {
    res.json({ success: true, data: await BannerService.updateGlobalHeroDesign(req.body), meta: { requestId: req.id } });
  } catch (err) { next(err); }
});

// Admin: create a banner
router.post(
  "/admin/banners",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const banner = await BannerService.createBanner(req.body);
      res
        .status(201)
        .json({ success: true, data: banner, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: update a banner (PATCH & POST supported)
router.patch(
  "/admin/banners/:id",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const banner = await BannerService.updateBanner(
        req.params.id as string,
        req.body,
      );
      res.json({ success: true, data: banner, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/banners/:id",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const banner = await BannerService.updateBanner(
        req.params.id as string,
        req.body,
      );
      res.json({ success: true, data: banner, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: toggle banner active/inactive
router.post(
  "/admin/banners/:id/toggle",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const banner = await BannerService.toggleBanner(req.params.id as string);
      res.json({ success: true, data: banner, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: delete a banner
router.delete(
  "/admin/banners/:id",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      await BannerService.deleteBanner(req.params.id as string);
      res.json({
        success: true,
        data: { deleted: true },
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: list ALL homepage sections (including hidden)
router.get("/admin/sections", requireAdminAuth, async (req, res, next) => {
  try {
    const sections = await BannerService.getAllSections();
    res.json({ success: true, data: sections, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

// Admin: upsert a homepage section
router.put(
  "/admin/sections",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const sectionType = req.body?.sectionType as HomepageSectionType;
      if (!sectionType || !Object.values(HomepageSectionType).includes(sectionType)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Invalid homepage section type.");
      }
      const section = await BannerService.upsertSection({ ...req.body, sectionType });
      res.json({ success: true, data: section, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: update a specific homepage section by type
router.put(
  "/admin/sections/:sectionType",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const sectionType = req.params.sectionType as HomepageSectionType;
      if (!sectionType || !Object.values(HomepageSectionType).includes(sectionType)) {
        throw new ApiError(400, "VALIDATION_ERROR", "Invalid homepage section type.");
      }
      const section = await BannerService.upsertSection({
        ...req.body,
        sectionType,
      });
      res.json({ success: true, data: section, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: reorder homepage sections
router.post(
  "/admin/sections/reorder",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const sections = await BannerService.reorderSections(req.body.ordering);
      res.json({ success: true, data: sections, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: toggle section visibility
router.post(
  "/admin/sections/:sectionType/toggle",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const sectionType = req.params.sectionType as HomepageSectionType;
      const section = await BannerService.toggleSection(sectionType);
      res.json({ success: true, data: section, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// Admin: remove a homepage section
router.delete(
  "/admin/sections/:sectionType",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const sectionType = req.params.sectionType as HomepageSectionType;
      const section = await BannerService.deleteSection(sectionType);
      res.json({ success: true, data: section, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);
// -------------------------------------------------------------
// 14. MEDIA & CLOUDINARY STORAGE
// -------------------------------------------------------------

router.post(
  "/media/upload",
  sessionLimiter,
  requireAdminAuth,
  requireRoles([AdminRole.CATALOG_MANAGER, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const { file, folder, publicId, fileName, tags, overwrite } =
        req.body || {};
      if (!file || typeof file !== "string") {
        throw new ApiError(
          400,
          "INVALID_INPUT",
          "file (string or data URI) is required",
        );
      }
      const result = await CloudinaryService.uploadImage({
        file,
        folder,
        publicId,
        fileName,
        tags,
        overwrite,
      });
      res
        .status(201)
        .json({ success: true, data: result, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/media/sign",
  sessionLimiter,
  requireAdminAuth,
  requireRoles([AdminRole.CATALOG_MANAGER, AdminRole.EDITOR]),
  (req, res, next) => {
    try {
      const folder = req.body?.folder || "muschio/uploads";
      const signatureData = CloudinaryService.generateSignature(folder);
      res.json({
        success: true,
        data: signatureData,
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/media/library",
  requireAdminAuth,
  requireRoles([AdminRole.CATALOG_MANAGER, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const prefix =
        typeof req.query.folder === "string"
          ? req.query.folder
          : "muschio/products";
      const nextCursor =
        typeof req.query.nextCursor === "string"
          ? req.query.nextCursor
          : undefined;
      const result = await CloudinaryService.listImages({ prefix, nextCursor });
      res.json({ success: true, data: result, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.delete(
  "/media",
  requireAdminAuth,
  requireRoles([AdminRole.CATALOG_MANAGER, AdminRole.EDITOR]),
  async (req, res, next) => {
    try {
      const publicId = (req.body?.publicId || req.query.publicId) as string;
      if (!publicId) {
        throw new ApiError(400, "INVALID_INPUT", "publicId is required");
      }
      const result = await CloudinaryService.deleteImage(publicId);
      res.json({ success: true, data: result, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

// 15. CUSTOMER & ADMIN HUMAN SUPPORT CHAT
function optionalCustomerAuth(req: any): string | null {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  const verified = verifyStorefrontToken(header.slice(7).trim());
  return verified && "customerId" in verified
    ? (verified as any).customerId
    : null;
}

router.get("/support/availability", async (req, res, next) => {
  try {
    res.json({
      success: true,
      data: await SupportService.getAvailability(),
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/support/conversations", async (req, res, next) => {
  try {
    const list = await SupportService.listCustomerConversations({
      customerId: optionalCustomerAuth(req),
      guestToken: req.headers["x-support-token"] as string | undefined,
    });
    res.json({ success: true, data: list, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/support/conversations",
  sessionLimiter,
  async (req, res, next) => {
    try {
      const customerId = optionalCustomerAuth(req);
      const headerToken =
        (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
        (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
      const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
      const orderAccessHeader = req.headers["x-order-access"] as string | undefined;

      let ownershipVerifiedByGrant = false;
      if (req.body?.orderNumber) {
        const order = await CheckoutService.getOrderByNumber(String(req.body.orderNumber));
        if (order) {
          const authz = await GuestOrderAccessService.authorizeOrderActor({
            order,
            customerId: customerId || authClaims?.customerId,
            guestSessionId: authClaims?.guestSessionId,
            cookieHeader: req.headers.cookie,
            orderAccessHeader,
            trackToken:
              typeof req.body?.token === "string"
                ? req.body.token
                : typeof req.body?.guestToken === "string"
                ? req.body.guestToken
                : undefined,
          });
          ownershipVerifiedByGrant = authz.authorized;
        }
      }

      const created = await SupportService.startConversation({
        customerId,
        guestName: req.body?.guestName,
        guestEmail: req.body?.guestEmail,
        guestContactVerify: req.body?.guestContactVerify,
        guestToken:
          (req.headers["x-support-token"] as string | undefined) ||
          req.body?.guestToken,
        orderNumber: req.body?.orderNumber,
        returnRequestId: req.body?.returnRequestId,
        ownershipVerifiedByGrant,
        subject: req.body?.subject,
        message: req.body?.message,
        clientMessageId: req.body?.clientMessageId,
        ip: req.ip,
      });
      res
        .status(201)
        .json({ success: true, data: created, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/support/conversations/:id", async (req, res, next) => {
  try {
    const conv = await SupportService.getCustomerConversation({
      conversationId: String(req.params.id),
      customerId: optionalCustomerAuth(req),
      guestToken: req.headers["x-support-token"] as string | undefined,
      after: typeof req.query.after === "string" ? req.query.after : undefined,
      markRead: req.query.markRead === "1",
    });
    res.json({ success: true, data: conv, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/support/conversations/:id/messages",
  sessionLimiter,
  async (req, res, next) => {
    try {
      const sent = await SupportService.sendCustomerMessage({
        conversationId: String(req.params.id),
        customerId: optionalCustomerAuth(req),
        guestToken: req.headers["x-support-token"] as string | undefined,
        body: req.body?.body || req.body?.message || "",
        clientMessageId: req.body?.clientMessageId,
        ip: req.ip,
      });
      res
        .status(sent.deduplicated ? 200 : 201)
        .json({ success: true, data: sent, meta: { requestId: req.id } });
    } catch (err) {
      next(err);
    }
  },
);

router.post("/support/conversations/:id/reopen", async (req, res, next) => {
  try {
    const conv = await SupportService.customerReopenConversation({
      conversationId: String(req.params.id),
      customerId: optionalCustomerAuth(req),
      guestToken: req.headers["x-support-token"] as string | undefined,
    });
    res.json({ success: true, data: conv, meta: { requestId: req.id } });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/admin/support/availability",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      res.json({
        success: true,
        data: await SupportService.getAvailability(),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/support/availability",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.json({
        success: true,
        data: await SupportService.setAvailability({
          online: Boolean(req.body?.online),
          adminId: admin.id,
          adminName: admin.name || admin.email,
        }),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/support/conversations",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      res.json({
        success: true,
        data: await SupportService.adminListConversations({
          status:
            typeof req.query.status === "string" ? req.query.status : undefined,
          search:
            typeof req.query.search === "string" ? req.query.search : undefined,
        }),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/support/conversations/:id",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      res.json({
        success: true,
        data: await SupportService.adminGetConversation(
          req.params.id as string,
          req.query.markRead !== "0",
        ),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/support/conversations/:id/messages",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.status(201).json({
        success: true,
        data: await SupportService.adminSendMessage({
          conversationId: req.params.id as string,
          adminId: admin.id,
          adminName: admin.name || admin.email,
          body: req.body?.body || req.body?.message || "",
          isInternal: Boolean(req.body?.isInternal),
          clientMessageId: req.body?.clientMessageId,
        }),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.patch(
  "/admin/support/conversations/:id",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.json({
        success: true,
        data: await SupportService.adminUpdateConversation({
          conversationId: req.params.id as string,
          adminId: admin.id,
          status: req.body?.status,
          assignedAdminId: req.body?.assignedAdminId,
          orderNumber: req.body?.orderNumber,
        }),
        meta: { requestId: req.id },
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post("/orders/cancel", async (req, res, next) => {
  try {
    if (!isTrustedMutationOrigin({ origin: req.headers.origin as string, referer: req.headers.referer as string, host: req.headers.host as string })) {
      throw new ApiError(403, "CSRF_REJECTED", "Cross-origin state mutation blocked");
    }
    const headerToken =
      (typeof req.headers["x-storefront-session"] === "string" && req.headers["x-storefront-session"].trim()) ||
      (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7).trim() : null);
    const authClaims = headerToken ? verifyStorefrontToken(headerToken) : null;
    const orderAccessHeader = req.headers["x-order-access"] as string | undefined;
    const orderNumber = String(req.body?.orderNumber || "").trim();
    if (!orderNumber) throw new ApiError(400, "INVALID_INPUT", "Order number is required");

    const order = await CheckoutService.getOrderByNumber(orderNumber);
    if (!order) throw new ApiError(404, "NOT_FOUND", "Order not found");

    const authz = await GuestOrderAccessService.authorizeOrderActor({
      order,
      customerId: authClaims?.customerId,
      guestSessionId: authClaims?.guestSessionId,
      cookieHeader: req.headers.cookie,
      orderAccessHeader,
      trackToken: req.body?.token,
    });
    if (!authz.authorized) {
      throw new ApiError(401, "SESSION_REQUIRED", "Order ownership verification is required");
    }

    const result = await OrderLifecycleService.customerCancelOrRequest({
      orderNumber: order.orderNumber,
      reason: req.body?.reason,
      customerId: authClaims?.customerId,
      guestSessionId: authClaims?.guestSessionId,
      ownershipVerifiedByGrant: true,
    });

    let refundResult: {
      refundStatus: string;
      refundId?: string | null;
      amount?: number;
      currency?: string;
      error?: string | null;
    } = { refundStatus: "NOT_APPLICABLE" };

    if (result.mode === "CANCELLED" && result.hasCapturedPayment) {
      refundResult = await OrderLifecycleService.initiateCancellationRefundIfNeeded({
        orderId: result.order.id,
        orderNumber: result.order.orderNumber,
        reason: req.body?.reason,
        actorId: authClaims?.customerId || null,
      });
    }

    if (result.mode === "CANCELLED") {
      const fullOrder = await CheckoutService.getOrderById(result.order.id).catch(() => result.order);
      await NotificationService.notifyOrderEvent({
        eventType: "ORDER_CANCELLED",
        eventKey: `order:${result.order.id}:cancelled_by_customer`,
        order: fullOrder,
        extra: {
          reason: req.body?.reason || "Cancelled by customer before preparation",
          refundState:
            refundResult.refundStatus === "SUCCEEDED"
              ? "REFUNDED"
              : result.hasCapturedPayment
                ? "PENDING_REFUND"
                : "NOT_APPLICABLE",
        },
      }).catch((err) => console.error("[NotificationService] cancel dispatch failed:", err));
    }

    res.setHeader("Cache-Control", "no-store");
    res.json({
      success: true,
      data: {
        ...result,
        refundStatus: refundResult.refundStatus,
        refund: refundResult,
      },
      meta: { requestId: req.id },
    });
  } catch (err) {
    next(err);
  }
});

router.get("/policies", async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const [policies, storeSettings, delivery] = await Promise.all([
      SettingsService.getPolicySettings(),
      SettingsService.getSettings(),
      DeliveryService.getSettings(),
    ]);
    res.json({
      success: true,
      data: {
        ...policies,
        freeShippingThreshold: storeSettings.freeShippingThreshold,
        deliveryEnabled: delivery.enabled,
        deliveryServices: delivery.rules,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/admin/policies",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: await SettingsService.getPolicySettings() });
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  "/admin/policies",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      const updated = await SettingsService.updatePolicySettings(req.body, {
        id: admin?.id,
        email: admin?.email,
        reason: req.body?.reason,
        expectedVersion: req.body?.expectedVersion,
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/design-config", async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: await SettingsService.getPublishedDesignConfig() });
  } catch (err) {
    next(err);
  }
});

router.get(
  "/admin/design-config",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: await SettingsService.getDesignConfigState() });
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  "/admin/design-config/draft",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.json({
        success: true,
        data: await SettingsService.saveDesignDraft(req.body, {
          id: admin?.id,
          email: admin?.email,
          note: req.body?.note,
        }),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/design-config/publish",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.json({
        success: true,
        data: await SettingsService.publishDesignConfig(
          req.body?.config !== undefined ? req.body.config : (Object.keys(req.body || {}).length ? req.body : undefined),
          { id: admin?.id, email: admin?.email, note: req.body?.note },
        ),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/design-config/reset",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.json({
        success: true,
        data: await SettingsService.resetDesignConfig(admin ? { id: admin.id, email: admin.email } : undefined),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/design-config/rollback",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      res.json({
        success: true,
        data: await SettingsService.rollbackDesignConfig(String(req.body?.versionId || ""), admin ? { id: admin.id, email: admin.email } : undefined),
      });
    } catch (err) {
      next(err);
    }
  },
);

router.get("/admin/delivery/settings", requireAdminAuth, requireRoles([AdminRole.SUPER_ADMIN]), async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, data: await DeliveryService.getSettings() });
  } catch (err) { next(err); }
});

router.post("/admin/delivery/settings", requireAdminAuth, requireRoles([AdminRole.SUPER_ADMIN]), async (req, res, next) => {
  try {
    res.json({ success: true, data: await DeliveryService.updateSettings(req.body, req.admin?.id) });
  } catch (err) { next(err); }
});

router.get(
  "/admin/payments/settings",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      const [settings, availability, history] = await Promise.all([
        SettingsService.getPaymentSettings(),
        PaymentService.getEffectiveAvailability(),
        SettingsService.getPaymentSettingsHistory(20),
      ]);
      res.json({ success: true, data: { settings, availability, history } });
    } catch (err) {
      next(err);
    }
  },
);

router.put(
  "/admin/payments/settings",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      const body = req.body?.config !== undefined ? req.body.config : req.body;
      const updated = await SettingsService.updatePaymentSettings(body, {
        id: admin?.id,
        email: admin?.email,
        reason: req.body?.reason,
        expectedVersion: req.body?.expectedVersion,
      });
      const availability = await PaymentService.getEffectiveAvailability();
      res.json({ success: true, data: { settings: updated, availability } });
    } catch (err) {
      next(err);
    }
  },
);

router.get(
  "/admin/payments/health",
  requireAdminAuth,
  requireRoles([AdminRole.SUPER_ADMIN]),
  async (_req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-store");
      res.json({ success: true, data: await PaymentService.getHealthSnapshot() });
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  "/admin/orders/:id/cod-collect",
  requireAdminAuth,
  requireRoles([AdminRole.ORDER_MANAGER]),
  async (req, res, next) => {
    try {
      const admin = (req as any).admin;
      const outcome = await PaymentService.recordCodCollection({
        orderId: String(req.params.id),
        collectionReference: req.body?.collectionReference,
        notes: req.body?.notes,
        actor: admin ? { id: admin.id, email: admin.email } : undefined,
      });
      res.json({ success: true, data: outcome });
    } catch (err) {
      next(err);
    }
  },
);

export { router as apiRouter };
