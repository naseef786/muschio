// -------------------------------------------------------------
// @muschio/api: Core Domain Services, Business Logic & Data Models
// -------------------------------------------------------------

export { prisma } from "./prisma";
export { parseSeoMetadataInput } from "./services/seo-metadata";
export { validateCatalogSlug, recordCatalogSlugChange, getCatalogSlugRedirect } from "./services/catalog-slugs";
export { CatalogService } from "./services/catalog.service";
export { getShopCatalogPage, readShopFilters, SHOP_PAGE_SIZE } from "./services/shop-catalog";
export type { ShopCatalogPage, ShopFilters, ShopParams } from "./services/shop-catalog";
export { syncProductVariants } from "./services/product-variants";
export { NotesService } from "./services/notes.service";
export { DiscoverySetService } from "./services/discovery-set.service";
export { CustomerService } from "./services/customer.service";
export { CustomerAdminService } from "./services/customer-admin.service";
export { AIScentDiscoveryService } from "./services/ai-discovery.service";
export { BannerService } from "./services/banner.service";
export { NewsletterService } from "./services/newsletter.service";
export type { NewsletterSubscriberRecord, NewsletterSubscribersSummary } from "./services/newsletter.service";
export { JournalService } from "./services/journal.service";
export { storefrontProduct } from "./services/storefront-catalog";
export { CartService } from "./services/cart.service";
export { CheckoutService } from "./services/checkout.service";
export { OrderLifecycleService } from "./services/order-lifecycle.service";
export { PaymentService } from "./services/payment.service";
export { SupportService } from "./services/support.service";
export { storefrontOrder, storefrontCheckoutOrder } from "./services/storefront-order";
export { CloudinaryService } from "./services/cloudinary.service";
export { AdminService } from "./services/admin.service";
export { SearchService } from "./services/search.service";
export { SettingsService } from "./services/settings.service";
export { MaintenanceService } from "./services/maintenance.service";
export { ReviewsService } from "./services/reviews.service";
export { ReturnsService } from "./services/returns.service";
export { AuditService } from "./services/audit.service";
export { TagService } from "./services/tag.service";
export { DeliveryService } from "./services/delivery.service";
export { InventoryService } from "./services/inventory.service";
export { LoyaltyService } from "./services/loyalty.service";
export { PromotionService } from "./services/promotion.service";
export { GiftCardService } from "./services/gift-card.service";
export { EmailService } from "./services/email.service";
export type { SendEmailParams, EmailServiceStatus } from "./services/email.service";
export { NotificationService, NOTIFICATION_MATRIX } from "./services/notification.service";
export type { NotificationEventType, NotificationTemplateContext } from "./services/notification.service";
export { BillingDocumentService } from "./services/billing-document.service";
export { renderBillingDocumentPdf, shapePdfText } from "./services/billing-pdf.service";
export {
  assertOrderOwner,
  createGuestSession,
  verifyStorefrontToken,
  signingSecret,
} from "./middleware/storefront-auth";
export {
  GuestOrderAccessService,
  ORDER_ACCESS_COOKIE_NAME,
  GUEST_SESSION_COOKIE_NAME,
  parseCookies,
  isTrustedMutationOrigin,
} from "./services/guest-order-access.service";
export { ApiError } from "./middleware/error-handler";
