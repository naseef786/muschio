import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from "react";
import { GlobalHeroDesignSchema, normalizeProductImageUrls, type GlobalHeroDesign } from "@muschio/types";
import {
  LayoutDashboard,
  LayoutList,
  Package,
  Layers,
  ShoppingBag,
  Sparkles,
  ShieldCheck,
  TrendingUp,
  Warehouse,
  RotateCcw,
  Star,
  Globe,
  FileText,
  ImageIcon,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  X,
  Share2,
  Save,
  CheckCircle2,
  Search,
  ExternalLink,
  Award,
  FileSpreadsheet,
  Upload,
  Edit3,
  LogOut,
  Menu,
  PanelLeft,
  PanelLeftClose,
  Bell,
  BellRing,
  Volume2,
  VolumeX,
  MessageSquare,
  Mail,
  Send,
  Clock,
  AlertTriangle,
  Tag,
  ArrowRight,
  Loader2,
  Gift,
  Users,
  Compass,
  MessageCircle,
} from "lucide-react";
import {
  BrandItem,
  NoteItem,
  ProductItem,
  ProductVariantItem,
  CollectionItem,
  TagItem,
  slugify,
  generateProductMetaTitle,
  generateProductMetaDescription,
  downloadExcelTemplate,
  exportCatalogToExcel,
} from "./seo-utils";
import { BulkCsvModal } from "./components/BulkCsvModal";
import { BrandModal } from "./components/BrandModal";
import { NoteModal } from "./components/NoteModal";
import { CollectionModal } from "./components/CollectionModal";
import { TagModal } from "./components/TagModal";
import { SearchableTagSelect } from "./components/SearchableTagSelect";
import { ScentProfileModal } from "./components/ScentProfileModal";
import { ScentFamilyModal, type AdminScentFamily } from "./components/ScentFamilyModal";
import { BulkScentProfileModal } from "./components/BulkScentProfileModal";
import { SearchableScentProfileSelect } from "./components/SearchableScentProfileSelect";
import { AdminLoginGate, AdminAuthSession } from "./components/AdminLoginGate";
import { MultiImageUploadField } from "./components/MultiImageUploadField";
import { MediaLibraryPicker } from "./components/MediaLibraryPicker";
import { MediaLibraryManager } from "./components/MediaLibraryManager";
import { OrderDetailModal } from "./components/OrderDetailModal";
import { MarketingPromotionsTab } from "./components/MarketingPromotionsTab";
import { BannerModal, BannerFormState } from "./components/BannerModal";
import { HomepageCarouselSettings, type EditableCarouselSection } from "./components/HomepageCarouselSettings";
import { HomepageSectionContentEditor, type EditableSectionContent } from "./components/HomepageSectionContentEditor";
import { HomepageCollectionsManager } from "./components/HomepageCollectionsManager";
import { SupportInboxTab } from "./components/SupportInboxTab";
import { NotificationsOutboxTab } from "./components/NotificationsOutboxTab";
import { ReturnsWorkflowTab, AdminReturnRow } from "./components/ReturnsWorkflowTab";
import { StorefrontDesignStudio } from "./components/StorefrontDesignStudio";
import { AdminPaymentSettings } from "./components/AdminPaymentSettings";
import { AdminDeliverySettings } from "./components/AdminDeliverySettings";
import { AdminMaintenanceSettings } from "./components/AdminMaintenanceSettings";
import { AdminPolicySettings } from "./components/AdminPolicySettings";
import {
  DEFAULT_STOREFRONT_DESIGN_CONFIG,
  ScentProfile,
  StorefrontDesignConfig,
  type HeroSectionConfig,
  type HousesSectionConfig,
} from "@muschio/types";

const CustomerManager = lazy(() => import("./components/CustomerManager").then((module) => ({ default: module.CustomerManager })));

type AdminTab =
  | "dashboard"
  | "products"
  | "media"
  | "collections"
  | "homepage-collections"
  | "tags"
  | "scent-profiles"
  | "scent-families"
  | "brands"
  | "notes"
  | "inventory"
  | "purchasing"
  | "returns"
  | "reviews"
  | "marketing"
  | "markets"
  | "orders"
  | "customers"
  | "support"
  | "notifications"
  | "enquiries"
  | "banners"
  | "settings"
  | "audit";

const TAB_TITLES: Record<AdminTab, string> = {
  dashboard: "Dashboard",
  products: "Products",
  media: "Media Library",
  collections: "Collections",
  "homepage-collections": "Homepage Collections",
  tags: "Tags & Curations",
  "scent-profiles": "Scent Profiles",
  "scent-families": "Scent Families",
  brands: "Brands",
  notes: "Notes",
  inventory: "Inventory",
  purchasing: "Purchasing",
  returns: "Returns",
  orders: "Orders & Real-Time Tracking",
  customers: "Customer Management",
  support: "Human Support Chat",
  notifications: "Transactional Email Delivery",
  enquiries: "VIP Enquiries & Concierge",
  reviews: "Reviews",
  marketing: "Promotions & Loyalty",
  markets: "Markets",
  banners: "Banners",
  settings: "Settings",
  audit: "Audit Log",
};

const TAB_SUBTITLES: Record<AdminTab, string> = {
  dashboard: "Store operations, inventory, and order activity",
  products: "Manage catalog products, pricing, and stock",
  media: "Bulk upload, organize, and remove Cloudinary images for products, brands, scent families, and notes",
  collections: "Curate fragrance collections and manage their products",
  "homepage-collections": "Choose, show/hide, and drag-and-drop reorder homepage collection tabs and sections",
  tags: "Curate fragrance tags, olfactory classifications, and storefront filter badges",
  "scent-profiles": "Manage olfactory profiles, imagery, bilingual descriptions, display order, and bulk fragrance mappings",
  "scent-families": "Manage scent families, hierarchy, bilingual descriptions, and Cloudinary images",
  brands: "Manage perfume brands, logos, hero images, and brand profiles",
  notes: "Manage scent notes and fragrance notes pyramid",
  inventory: "Warehouse locations and stock allocation",
  purchasing: "Supplier purchase orders and incoming stock",
  returns: "Customer returns, manual pickup scheduling, and warehouse inspection",
  orders: "Live customer orders, real-time cancellations, and dispatch workflow",
  customers: "Customer accounts, guest purchases, order history, and preferences",
  support: "Live two-way human customer support inbox, order context, and availability",
  notifications: "Durable email outbox, delivery confirmation webhooks, and safe retries",
  enquiries: "Live concierge consultations, bespoke inquiries, and VIP messages",
  reviews: "Moderate customer product ratings and reviews",
  marketing: "Automatic promotions, coupons, VIP discovery vouchers, gift cards, and rewards",
  markets: "UAE & configured currencies and VAT rates",
  banners: "Homepage hero sliders, promos, and announcements",
  settings: "Social media links, contact info, and store settings",
  audit: "System security log and admin user activity",
};

interface LiveEventItem {
  id: string;
  eventName: string;
  aggregateType: string;
  aggregateId: string;
  payload: any;
  createdAt: string;
  read?: boolean;
}

interface EnquiryItem {
  id: string;
  aggregateId?: string;
  enquiryId?: string;
  name: string;
  email: string;
  phone?: string;
  subject?: string;
  message: string;
  fragranceInterest?: string;
  status: "NEW" | "IN_PROGRESS" | "RESOLVED" | "ARCHIVED";
  receivedAt?: string;
  createdAt?: string;
  lastAdminNote?: string;
}

interface LiveToast {
  id: string;
  type: "order" | "cancel" | "enquiry" | "review" | "return" | "settings" | "system";
  title: string;
  message: string;
  time: string;
}

type BannerSlot = "HERO_SLIDER" | "CAMPAIGN_MID" | "PROMO_STRIP" | "ANNOUNCEMENT_BAR";

interface BannerItem extends Partial<BannerFormState> {
  id: string;
  slot: BannerSlot;
  eyebrowEn: string;
  eyebrowAr: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  ctaTextEn: string;
  ctaTextAr: string;
  ctaUrl: string;
  secondaryCtaTextEn: string;
  secondaryCtaTextAr: string;
  secondaryCtaUrl: string;
  imageUrl: string;
  mobileImageUrl: string;
  overlayLabelEn: string;
  overlayLabelAr: string;
  sortOrder: number;
  isActive: boolean;
  startsAt: string;
  endsAt: string;
}

interface HomepageSectionItem {
  id: string;
  sectionType: string;
  titleEn: string;
  titleAr: string;
  subtitleEn?: string | null;
  subtitleAr?: string | null;
  sortOrder: number;
  isVisible: boolean;
  config?: HeroSectionConfig | HousesSectionConfig | Record<string, any> | null;
}

interface AuditLogItem {
  action: string;
  res: string;
  user: string;
  time: string;
}

interface StoreSettings {
  instagramUrl: string;
  instagramHandle: string;
  whatsappPhone: string;
  whatsappNumber: string;
  whatsappDefaultMsg: string;
  tiktokUrl: string;
  tiktokHandle: string;
  twitterUrl: string;
  twitterHandle: string;
  youtubeUrl: string;
  conciergeEmail: string;
  conciergePhone: string;
  announcementBarEn: string;
  announcementBarAr: string;
  freeShippingThreshold: number;
  footerTaglineEn: string;
  footerTaglineAr: string;
  footerRegionsEn: string;
  footerRegionsAr: string;
  footerSocialTitleEn: string;
  footerSocialTitleAr: string;
  footerCollectionTitleEn: string;
  footerCollectionTitleAr: string;
  footerHousesTitleEn: string;
  footerHousesTitleAr: string;
  footerCareTitleEn: string;
  footerCareTitleAr: string;
  footerCopyrightEn: string;
  footerCopyrightAr: string;
}

const SLOT_LABELS: Record<BannerSlot, string> = {
  HERO_SLIDER: "Hero Slider",
  CAMPAIGN_MID: "Campaign Mid-Page",
  PROMO_STRIP: "Promo Strip",
  ANNOUNCEMENT_BAR: "Announcement Bar",
};

const SLOT_COLORS: Record<BannerSlot, string> = {
  HERO_SLIDER: "bg-black text-white dark:bg-white dark:text-black",
  CAMPAIGN_MID: "bg-neutral-200 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700",
  PROMO_STRIP: "bg-neutral-100 text-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-800",
  ANNOUNCEMENT_BAR: "border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400",
};

const SECTION_LABELS: Record<string, string> = {
  HERO_BANNER: "Hero Campaign Banner",
  DISCOVERY_STRIP: "Quick Discovery Strip",
  FEATURED_PRODUCTS: "Signature Selection Grid",
  HOUSES_GRID: "Prestige Houses",
  NOTES_GRID: "Discover Your Scent / Scent Profiles",
  CUSTOM_BANNER: "Promotional Offer & Deal Banner",
  DISCOVERY_SETS: "Discovery Sets Feature",
  JOURNAL_FEATURE: "Muschio Journal",
  TRUST_INDICATORS: "Service Guarantees",
};

function isMockItem(item: any): boolean {
  if (!item || typeof item !== "object") return false;
  const id = String(item.id || "");
  if ([
    "p1", "p2", "p3", "p4",
    "b1", "b2", "b3", "b4", "b5", "b6",
    "n1", "n2", "n3", "n4", "n5",
    "col-signature", "col-oriental", "col-1", "col-2", "col-3",
    "ord-1", "ord-2", "ord-3",
    "enq-demo-1", "enq-demo-2",
    "ret-1", "ret-2",
    "rev-1", "rev-2",
    "bnr-1", "bnr-2",
    "sec-1", "sec-2", "sec-3", "sec-4", "sec-5", "sec-6", "sec-7", "sec-8",
  ].includes(id)) {
    return true;
  }
  const num = String(item.number || item.orderNumber || "");
  if (["MSC-2026-981245", "MSC-2026-981244", "MSC-2026-981240", "RET-2026-001", "RET-2026-002", "ENQ-DEMO-01", "ENQ-DEMO-02"].includes(num)) {
    return true;
  }
  if (typeof item.customer === "string" && (
    item.customer.includes("Sultan Al-Nuaimi") ||
    item.customer.includes("Fatima Al-Zahra") ||
    item.customer.includes("Rashid Mansoor") ||
    item.customer.includes("Ahmad Al-Ghamdi") ||
    item.customer.includes("Leila H.") ||
    item.customer.includes("Ahmad Al Maktoum") ||
    item.customer.includes("Nasser Al-Qasimi")
  )) {
    return true;
  }
  if (typeof item.name === "string" && (
    item.name.includes("Sheikha Maryam") ||
    item.name.includes("Tariq Bin Laden")
  )) {
    return true;
  }
  return false;
}

function usePersistentState<T>(key: string, initialValue: T): [T, React.Dispatch<React.SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => {
    if (typeof window === "undefined") return initialValue;
    try {
      const item = localStorage.getItem(`muschio_admin_${key}`);
      if (item) {
        const parsed = JSON.parse(item);
        if (Array.isArray(parsed)) {
          const sanitized = parsed.filter((it) => !isMockItem(it));
          try {
            localStorage.setItem(`muschio_admin_${key}`, JSON.stringify(sanitized));
          } catch { }
          return sanitized as unknown as T;
        }
        return parsed;
      }
      return initialValue;
    } catch {
      return initialValue;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(`muschio_admin_${key}`, JSON.stringify(state));
    } catch (err) {
      console.warn(`Failed to persist muschio_admin_${key}`, err);
    }
  }, [key, state]);

  return [state, setState];
}

export function App() {
  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [adminTheme, setAdminTheme] = usePersistentState<"light" | "dark">("theme", "light");
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = usePersistentState<boolean>(
    "sidebar_collapsed",
    false
  );

  // Sync theme with <html> class for Tailwind dark: support & native color-scheme
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (adminTheme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [adminTheme]);

  // Admin Security Authentication Session
  const [authSession, setAuthSession] = useState<AdminAuthSession | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const saved =
        localStorage.getItem("muschio_admin_auth") ||
        sessionStorage.getItem("muschio_admin_auth");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const authSessionRef = useRef<AdminAuthSession | null>(authSession);
  const sessionLoginTimeRef = useRef<number>(Date.now());

  useEffect(() => {
    authSessionRef.current = authSession;
    if (authSession?.token) {
      sessionLoginTimeRef.current = Date.now();
    }
  }, [authSession]);

  const handleUnauthorized = useCallback(() => {
    // 3-second grace period after logging in: ignore any old in-flight 401s from before session establishment
    if (Date.now() - sessionLoginTimeRef.current < 3000) {
      console.log("[Admin Security] Ignoring 401 during initial session establishment grace window.");
      return;
    }
    try {
      localStorage.removeItem("muschio_admin_auth");
      sessionStorage.removeItem("muschio_admin_auth");
    } catch { }
    setAuthSession(null);
  }, []);

  const handleLogout = () => {
    sessionLoginTimeRef.current = 0; // Force immediate logout
    try {
      localStorage.removeItem("muschio_admin_auth");
      sessionStorage.removeItem("muschio_admin_auth");
    } catch { }
    setAuthSession(null);
  };

  // Intercept any 401 Unauthorized response across the admin dashboard and redirect immediately to login
  useEffect(() => {
    if (typeof window === "undefined") return;

    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const response = await originalFetch(...args);
      if (response.status === 401) {
        const url = typeof args[0] === "string" ? args[0] : (args[0] as Request)?.url || "";
        // Only inspect authenticated admin routes (never storefront or login endpoints)
        // A background live-order poll can briefly receive a stale 401 while a
        // deployment, tab, or session refresh settles. It must not force the
        // entire admin console back to the login screen.
        const isLiveOrdersPoll = url.includes("/admin/orders/live");
        if (
          url.includes("/admin/") &&
          !url.includes("/admin/auth/login") &&
          !url.includes("/admin/login") &&
          !isLiveOrdersPoll
        ) {
          const init = args[1] as RequestInit | undefined;
          let hasAuthHeader = false;
          if (init?.headers) {
            if (init.headers instanceof Headers) {
              hasAuthHeader = init.headers.has("Authorization");
            } else if (Array.isArray(init.headers)) {
              hasAuthHeader = init.headers.some(([k]) => k.toLowerCase() === "authorization");
            } else if (typeof init.headers === "object") {
              hasAuthHeader = Boolean(
                (init.headers as any).Authorization ||
                (init.headers as any).authorization
              );
            }
          } else if (args[0] instanceof Request) {
            hasAuthHeader = args[0].headers.has("Authorization");
          }

          if (hasAuthHeader && authSessionRef.current) {
            console.warn(`[Admin Security] 401 Unauthorized received from ${url}. Switching immediately to login page.`);
            handleUnauthorized();
          }
        }
      }
      return response;
    };

    return () => {
      window.fetch = originalFetch;
    };
  }, [handleUnauthorized]);

  // 1. PRODUCTS (PRO SEO ENHANCED)
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [productsLoadState, setProductsLoadState] = useState<"loading" | "ready" | "error">("loading");

  const [productSearch, setProductSearch] = useState("");
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>("ALL");
  const [selectedScentProfileFilter, setSelectedScentProfileFilter] = useState<string>("ALL");
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [showBulkScentModal, setShowBulkScentModal] = useState(false);
  const [showProductModal, setShowProductModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [adminProductPage, setAdminProductPage] = useState(1);
  const ADMIN_PRODUCTS_PER_PAGE = 15;

  // 1b. TAGS STATE
  const [tags, setTags] = usePersistentState<TagItem[]>("tags", []);
  const [tagSearch, setTagSearch] = useState("");
  const [showTagModal, setShowTagModal] = useState(false);
  const [editingTag, setEditingTag] = useState<TagItem | null>(null);

  // 1c. SCENT PROFILES STATE
  const [scentProfiles, setScentProfiles] = useState<ScentProfile[]>([]);
  const [scentProfileSearch, setScentProfileSearch] = useState("");
  const [showScentProfileModal, setShowScentProfileModal] = useState(false);
  const [scentProfileToEdit, setScentProfileToEdit] = useState<ScentProfile | null>(null);

  // 1d. SCENT FAMILIES STATE
  const [scentFamilies, setScentFamilies] = useState<AdminScentFamily[]>([]);
  const [scentFamilySearch, setScentFamilySearch] = useState("");
  const [showScentFamilyModal, setShowScentFamilyModal] = useState(false);
  const [scentFamilyToEdit, setScentFamilyToEdit] = useState<AdminScentFamily | null>(null);

  // GLOBAL DELETE CONFIRMATION STATE (SAFETY & FALLBACK)
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean;
    itemType: "Product" | "Collection" | "Tag" | "Scent Profile" | "Scent Family" | "Maison" | "Scent Note" | "Banner" | "Review" | "Enquiry";
    itemId: string;
    itemName: string;
    warning?: string;
    isDeleting: boolean;
    onConfirm: () => Promise<void>;
  }>({
    isOpen: false,
    itemType: "Product",
    itemId: "",
    itemName: "",
    warning: "",
    isDeleting: false,
    onConfirm: async () => { },
  });

  // SAVE LOADING STATES FOR SECTIONS
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [isSavingBanner, setIsSavingBanner] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedTagFilter !== "ALL") {
        const hasTag =
          (p.tags || []).some((t) => t.id === selectedTagFilter || t.slug === selectedTagFilter) ||
          (p.tagIds || []).includes(selectedTagFilter);
        if (!hasTag) return false;
      }
      if (selectedScentProfileFilter !== "ALL") {
        const hasProfile =
          (p.scentProfiles || []).some((sp) => sp.id === selectedScentProfileFilter || sp.slug === selectedScentProfileFilter) ||
          (p.scentProfileIds || []).includes(selectedScentProfileFilter);
        if (!hasProfile) return false;
      }
      if (!productSearch.trim()) return true;
      const q = productSearch.toLowerCase();
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.nameAr && p.nameAr.includes(q))
      );
    });
  }, [products, productSearch, selectedTagFilter, selectedScentProfileFilter]);

  const totalAdminProductPages = Math.ceil(filteredProducts.length / ADMIN_PRODUCTS_PER_PAGE) || 1;

  const paginatedAdminProducts = useMemo(() => {
    const safePage = Math.min(Math.max(1, adminProductPage), totalAdminProductPages);
    const start = (safePage - 1) * ADMIN_PRODUCTS_PER_PAGE;
    return filteredProducts.slice(start, start + ADMIN_PRODUCTS_PER_PAGE);
  }, [filteredProducts, adminProductPage, totalAdminProductPages]);

  useEffect(() => {
    setAdminProductPage(1);
  }, [productSearch]);

  const catalogDeals = useMemo(() => {
    return products.flatMap((p) => {
      const dealVariants = (p.variants || []).filter((v: any) => {
        const reg = Number(v.compareAtPrice || v.regularPrice || v.basePrice || 0);
        const sell = Number(v.price || 0);
        return reg > sell && sell > 0;
      });
      return dealVariants.map((v: any) => {
        const reg = Number(v.compareAtPrice || v.regularPrice || v.basePrice || 0);
        const sell = Number(v.price || 0);
        const savings = reg - sell;
        const pct = Math.round((savings / reg) * 100);
        return {
          productId: p.id,
          name: p.name,
          nameAr: p.nameAr,
          brand: p.brand,
          image: p.images?.[0] || "/product-placeholder.svg",
          volume: v.volume || (v.volumeMl ? `${v.volumeMl}ml` : "100ml"),
          regularPrice: reg,
          dealPrice: sell,
          savings,
          discountPct: pct,
        };
      });
    });
  }, [products]);
  const [productForm, setProductForm] = useState({
    sku: "",
    name: "",
    nameAr: "",
    brand: "Amouage",
    scentFamily: "Woody Amber",
    perfumer: "",
    perfumerBio: "",
    concentration: "EXTRAIT_DE_PARFUM",
    volumeMl: 100,
    price: "",
    imageUrl: "",
    images: [] as string[],
    stock: 20,
    testerStock: 2,
    warehouse: "DXB-MAIN",
    topNotes: "",
    heartNotes: "",
    baseNotes: "",
    descriptionEn: "",
    descriptionAr: "",
    metaTitle: "",
    metaDescription: "",
    status: "PUBLISHED" as const,
    isFeatured: false,
    tagIds: [] as string[],
    scentProfileIds: [] as string[],
    variants: [
      {
        id: "var-init-1",
        sku: "AMO-INT53-100",
        volume: "100ml",
        volumeMl: 100,
        price: 1850,
        discountPrice: null as number | null,
        stockQuantity: 20,
        isDefault: true,
      },
    ] as ProductVariantItem[],
  });
  const openedProductForm = useRef<typeof productForm | null>(null);

  // 1.5. COLLECTIONS & PREFERENCE CURATIONS
  const [collections, setCollections] = usePersistentState<CollectionItem[]>("admin_collections", []);
  const [collectionSearch, setCollectionSearch] = useState("");
  const [showCollectionModal, setShowCollectionModal] = useState(false);
  const [collectionToEdit, setCollectionToEdit] = useState<CollectionItem | null>(null);
  const [designConfigState, setDesignConfigState] = useState<StorefrontDesignConfig>(
    DEFAULT_STOREFRONT_DESIGN_CONFIG,
  );

  // 2. BRANDS & PRESTIGE MAISONS (PRO SEO)
  const [brands, setBrands] = usePersistentState<BrandItem[]>("brands", []);

  const [brandSearch, setBrandSearch] = useState("");
  const [showBrandModal, setShowBrandModal] = useState(false);
  const [brandToEdit, setBrandToEdit] = useState<BrandItem | null>(null);

  const filteredBrands = useMemo(() => {
    if (!brandSearch.trim()) return brands;
    const q = brandSearch.toLowerCase();
    return brands.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.countryEn.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q)
    );
  }, [brands, brandSearch]);

  // 3. SCENT NOTES (PRO SEO)
  const [notes, setNotes] = usePersistentState<NoteItem[]>("notes", []);

  const [noteSearch, setNoteSearch] = useState("");
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteToEdit, setNoteToEdit] = useState<NoteItem | null>(null);

  const filteredNotes = useMemo(() => {
    if (!noteSearch.trim()) return notes;
    const q = noteSearch.toLowerCase();
    return notes.filter(
      (n) =>
        n.nameEn.toLowerCase().includes(q) ||
        n.nameAr.includes(q) ||
        n.family.toLowerCase().includes(q) ||
        n.slug.toLowerCase().includes(q)
    );
  }, [notes, noteSearch]);

  // Live Dashboard Metrics
  const [dashboardMetrics, setDashboardMetrics] = useState<{
    allProducts?: number;
    totalProducts?: number;
    draftProducts?: number;
    totalOrders?: number;
    orderStatusCounts?: Record<string, number>;
    totalRevenue?: number;
    lowStockCount?: number;
    lowStockItems?: any[];
    recentOrders?: any[];
  } | null>(null);
  const [countsStatus, setCountsStatus] = useState<"loading" | "fresh" | "stale" | "error">("loading");
  const [countsUpdatedAt, setCountsUpdatedAt] = useState<number | null>(null);
  const countsRequestRef = useRef(0);

  const refreshDashboardMetrics = useCallback(async () => {
    const token = authSessionRef.current?.token;
    if (!token) return;
    const requestId = ++countsRequestRef.current;
    try {
      const response = await fetch("/api/v1/admin/counts", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Dashboard totals unavailable");
      const body = await response.json();
      if (!body?.success || !Number.isInteger(body.data?.allProducts) || !Number.isInteger(body.data?.totalProducts) || !Number.isInteger(body.data?.draftProducts) || !Number.isInteger(body.data?.totalOrders) || !body.data?.orderStatusCounts) {
        throw new Error("Dashboard totals unavailable");
      }
      if (requestId !== countsRequestRef.current || authSessionRef.current?.token !== token) return;
      setDashboardMetrics((previous) => ({ ...(previous || {}), ...body.data }));
      setCountsUpdatedAt(Date.now());
      setCountsStatus("fresh");
    } catch {
      if (requestId !== countsRequestRef.current || authSessionRef.current?.token !== token) return;
      setCountsStatus((current) => current === "fresh" || current === "stale" ? "stale" : "error");
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem("muschio_admin_products");
      localStorage.removeItem("muschio_admin_orders");
    } catch {
      // Browser storage may be disabled; these lists are memory-only now.
    }
  }, []);

  useEffect(() => {
    countsRequestRef.current += 1;
    setDashboardMetrics(null);
    setCountsUpdatedAt(null);
    setCountsStatus("loading");
    if (!authSession?.token) return;
    void refreshDashboardMetrics();
    const timer = window.setInterval(() => void refreshDashboardMetrics(), 60_000);
    return () => window.clearInterval(timer);
  }, [authSession?.token, refreshDashboardMetrics]);

  // Sync live products, brands, notes, and collections from PostgreSQL
  useEffect(() => {
    if (!authSession?.token) return;
    let active = true;
    setProductsLoadState("loading");
    const token = authSession.token;
    const authHeaders: Record<string, string> = { Authorization: `Bearer ${token}` };

    Promise.all([
      fetch("/api/v1/admin/products", { headers: authHeaders }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/brands").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/notes").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/admin/collections", { headers: authHeaders }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/admin/dashboard", { headers: authHeaders }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/admin/tags", { headers: authHeaders }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/scent-profiles").then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/v1/admin/scent-families", { headers: authHeaders }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]).then(([prodRes, brandRes, noteRes, colRes, dashRes, tagRes, scentRes, familyRes]) => {
      if (!active) return;
      if (scentRes?.data && Array.isArray(scentRes.data)) {
        setScentProfiles(scentRes.data);
      }
      if (familyRes?.data && Array.isArray(familyRes.data)) {
        setScentFamilies(familyRes.data);
      }
      if (dashRes?.success && dashRes.data) {
        setDashboardMetrics((previous) => ({
          ...(previous || {}),
          totalRevenue: dashRes.data.totalRevenue,
          lowStockCount: dashRes.data.lowStockCount,
          lowStockItems: dashRes.data.lowStockItems,
          recentOrders: dashRes.data.recentOrders,
        }));
      }
      if (prodRes?.data && Array.isArray(prodRes.data)) {
        const dbProducts: ProductItem[] = prodRes.data.map((p: any) => {
          const variantsList: ProductVariantItem[] = Array.isArray(p.variants) && p.variants.length > 0
            ? p.variants.map((v: any, idx: number) => {
              const regPrice = v.compareAtPrice ? Number(v.compareAtPrice) : Number(v.price) || 0;
              const discPrice = v.discountPrice ? Number(v.discountPrice) : (v.compareAtPrice ? Number(v.price) : null);
              const sellingPrice = discPrice !== null && discPrice > 0 && discPrice < regPrice
                ? discPrice
                : (Number(v.price) || regPrice);
              return {
                id: v.id,
                sku: v.sku,
                volume: v.volume || (v.volumeMl ? `${v.volumeMl}ml` : v.sizeLabelEn || "100ml"),
                volumeMl: v.volumeMl || 100,
                basePrice: regPrice,
                regularPrice: regPrice,
                originalPrice: regPrice,
                price: sellingPrice,
                discountPrice: sellingPrice < regPrice ? sellingPrice : null,
                salePrice: sellingPrice < regPrice ? sellingPrice : null,
                stockQuantity: v.inventory?.sealedQuantity ?? v.stockQuantity ?? 20,
                isDefault: v.isDefault ?? idx === 0,
                isSampleVial: Boolean(v.isSampleVial),
              };
            })
            : [
              {
                id: `var-${p.id}`,
                sku: `SKU-${p.slug}`,
                volume: "100ml",
                volumeMl: 100,
                regularPrice: 1000,
                originalPrice: 1000,
                price: 1000,
                discountPrice: null,
                salePrice: null,
                stockQuantity: 20,
                isDefault: true,
              },
            ];
          const defaultV = variantsList.find((v) => v.isDefault) || variantsList[0] || {
            sku: p.slug || "SKU-DEF",
            volumeMl: 100,
            price: 1000,
            stockQuantity: 20,
          };
          return {
            id: p.id,
            sku: defaultV.sku,
            name: p.nameEn,
            nameAr: p.nameAr,
            slug: p.slug,
            brand: p.brand?.name || "Haute Niche",
            brandSlug: p.brand?.slug || "brand",
            scentFamily: p.scentFamily?.nameEn || "Woody Amber",
            perfumer: (p.perfumers && p.perfumers.length > 0)
              ? p.perfumers.map((rel: any) => rel.perfumer?.name || rel.name).filter(Boolean).join(", ")
              : p.perfumer || "",
            perfumers: p.perfumers?.map((rel: any) => rel.perfumer?.name || rel.name).filter(Boolean) || [],
            perfumerBio: p.perfumers?.[0]?.perfumer?.bioEn || p.perfumerBio || "",
            concentration: p.concentration || "EXTRAIT_DE_PARFUM",
            gender: p.gender || "UNISEX",
            volumeMl: defaultV.volumeMl || 100,
            price: `${defaultV.price} AED`,
            costPrice: "0 AED",
            stock: defaultV.stockQuantity,
            testerStock: p.variants?.[0]?.inventory?.testerQuantity ?? 2,
            reserved: 0,
            warehouse: "DXB-MAIN",
            topNotes: p.notes?.filter((n: any) => n.position === "TOP").map((n: any) => n.note?.nameEn || n.nameEn) || [],
            heartNotes: p.notes?.filter((n: any) => n.position === "HEART").map((n: any) => n.note?.nameEn || n.nameEn) || [],
            baseNotes: p.notes?.filter((n: any) => n.position === "BASE").map((n: any) => n.note?.nameEn || n.nameEn) || [],
            taglineEn: p.taglineEn || "",
            taglineAr: p.taglineAr || "",
            descriptionEn: p.descriptionEn || "",
            descriptionAr: p.descriptionAr || "",
            metaTitle: p.metaTitleEn || "",
            metaDescription: p.metaDescriptionEn || "",
            imageUrl: normalizeProductImageUrls(p.images?.length ? p.images : p.imageUrl)[0],
            images: normalizeProductImageUrls(p.images?.length ? p.images : p.imageUrl),
            imageAlt: p.nameEn,
            status: p.isPublished ? "PUBLISHED" : "DRAFT",
            isFeatured: Boolean(p.isFeatured),
            tags: Array.isArray(p.tags) ? p.tags.map((pt: any) => pt.tag || pt) : [],
            tagIds: Array.isArray(p.tags) ? p.tags.map((pt: any) => (pt.tag ? pt.tag.id : pt.id)) : [],
            scentProfiles: Array.isArray(p.scentProfiles) ? p.scentProfiles.map((psp: any) => psp.scentProfile || psp) : [],
            scentProfileIds: Array.isArray(p.scentProfiles) ? p.scentProfiles.map((psp: any) => (psp.scentProfile ? psp.scentProfile.id : psp.id || psp.scentProfileId)) : [],
            variants: variantsList,
          };
        });
        setProducts(dbProducts);
        setProductsLoadState("ready");
      } else {
        setProductsLoadState("error");
      }
      if (tagRes?.data && Array.isArray(tagRes.data)) {
        setTags(tagRes.data.filter((t: any) => !isMockItem(t)).map((t: any) => ({
          id: t.id,
          nameEn: t.nameEn,
          nameAr: t.nameAr || t.nameEn,
          slug: t.slug,
          description: t.description || "",
          colorHex: t.colorHex || "#D4AF37",
          isFeatured: Boolean(t.isFeatured),
          productCount: t._count?.products ?? t.productCount ?? 0,
        })));
      }
      if (brandRes?.data && Array.isArray(brandRes.data)) {
        setBrands(brandRes.data.filter((b: any) => !isMockItem(b)).map((b: any) => ({
          id: b.id,
          name: b.name,
          slug: b.slug,
          type: b.type,
          countryEn: b.countryOfOrigin || "France",
          countryAr: b.countryOfOrigin || "فرنسا",
          year: 1983,
          perfumer: "Master Perfumer",
          storyEn: b.descriptionEn || "",
          storyAr: b.descriptionAr || "",
          metaTitle: b.metaTitleEn || "",
          metaDescription: b.metaDescriptionEn || "",
          logoUrl: b.logoUrl || "",
          heroImageUrl: b.heroImageUrl || "",
          perfumesCount: b._count?.products || 1,
        })));
      }
      if (noteRes?.data && Array.isArray(noteRes.data)) {
        setNotes(noteRes.data.filter((n: any) => !isMockItem(n)).map((n: any) => ({
          id: n.id,
          nameEn: n.nameEn,
          nameAr: n.nameAr,
          slug: n.slugEn || n.slug,
          family: n.categoryEn || "General",
          heroImageUrl: n.heroImageUrl || "",
          thumbnailUrl: n.thumbnailUrl || "",
          status: (n.status || "PUBLISHED") as "PUBLISHED" | "DRAFT" | "ARCHIVED",
          descriptionEn: n.descriptionEn || "",
          descriptionAr: n.descriptionAr || "",
          metaTitle: n.metaTitleEn || "",
          metaDescription: n.metaDescriptionEn || "",
          perfumesCount: n._count?.products ?? n.productCount ?? 0,
        })));
      }
      if (colRes?.data && Array.isArray(colRes.data)) {
        setCollections(colRes.data.filter((c: any) => !isMockItem(c)).map((c: any) => ({
          id: c.id,
          nameEn: c.nameEn,
          nameAr: c.nameAr,
          slug: c.slug,
          descriptionEn: c.descriptionEn || "",
          descriptionAr: c.descriptionAr || "",
          heroImageUrl: c.heroImageUrl || "",
          isFeatured: Boolean(c.isFeatured),
          productCount: c.productCount || (c.productIds ? c.productIds.length : (c.products ? c.products.length : 0)),
          productIds: c.productIds || c.products?.map((p: any) => p.id) || [],
          products: c.products || [],
          createdAt: c.createdAt,
          updatedAt: c.updatedAt,
        })));
      }
    }).catch(() => {
      if (active) setProductsLoadState("error");
    });
    return () => {
      active = false;
    };
  }, [authSession?.token]);

  // 3. ORDERS
  const [orders, setOrders] = useState<any[]>([]);
  const [ordersLoadState, setOrdersLoadState] = useState<"loading" | "ready" | "error">("loading");
  const ordersEmptyMessage = ordersLoadState === "loading"
    ? "Loading recent orders…"
    : ordersLoadState === "error"
      ? "Recent orders could not be loaded."
      : "No orders match the current filters.";

  const [orderSearch, setOrderSearch] = useState("");
  const [orderMarketFilter, setOrderMarketFilter] = useState("ALL");
  const [orderStatusFilter, setOrderStatusFilter] = useState("ALL");
  const [selectedOrderForDetail, setSelectedOrderForDetail] = useState<any | null>(null);
  const [showOrderDetailModal, setShowOrderDetailModal] = useState(false);
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    order: any;
    nextStatus: string;
    reason: string;
    carrier: string;
    trackingNumber: string;
    submitting: boolean;
    error: string | null;
  } | null>(null);

  const requestOrderStatusChange = (order: any, nextStatus: string) => {
    if (!nextStatus || nextStatus === order.status) return;
    setPendingStatusChange({
      order,
      nextStatus,
      reason: "",
      carrier: order.carrier || "DHL_EXPRESS",
      trackingNumber: order.trackingNumber || "",
      submitting: false,
      error: null,
    });
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderMarketFilter !== "ALL" && o.market !== orderMarketFilter) return false;
      if (orderStatusFilter !== "ALL" && o.status !== orderStatusFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          (o.number && o.number.toLowerCase().includes(q)) ||
          (o.customer && o.customer.toLowerCase().includes(q)) ||
          (o.email && o.email.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [orders, orderMarketFilter, orderStatusFilter, orderSearch]);

  // Real-Time Notification & Live Event State
  const [liveEvents, setLiveEvents] = useState<LiveEventItem[]>([]);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isAudioEnabled, setIsAudioEnabled] = usePersistentState<boolean>("admin_audio_notifications", true);
  const notificationRef = useRef<HTMLDivElement>(null);

  // Auto-collapse notifications popover on click outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        notificationRef.current &&
        !notificationRef.current.contains(e.target as Node)
      ) {
        setIsNotificationOpen(false);
      }
    };
    if (isNotificationOpen) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [isNotificationOpen]);

  // Keyboard shortcuts: Ctrl+B / Cmd+B to toggle sidebar collapse, Esc to close overlays
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setIsSidebarCollapsed((prev) => !prev);
      }
      if (e.key === "Escape") {
        setIsNotificationOpen(false);
        setIsMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [setIsSidebarCollapsed]);
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [enquiryLoadError, setEnquiryLoadError] = useState<string | null>(null);
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<string>("ALL");
  const [enquirySearch, setEnquirySearch] = useState<string>("");
  const [isLiveActive, setIsLiveActive] = useState<boolean>(true);
  const lastPollTimeRef = useRef<string>(new Date(Date.now() - 60000).toISOString());
  const pollerFailuresRef = useRef<number>(0);
  const isPollingBusyRef = useRef<boolean>(false);

  // Web Audio API Luxury Ambient Chime Synthesizer
  const playLuxuryChime = (toneType: "order" | "cancel" | "enquiry" = "order") => {
    if (!isAudioEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      const now = ctx.currentTime;
      if (toneType === "order") {
        // Dual Bell Sine: E5 (659.25Hz) -> A5 (880Hz)
        const osc1 = ctx.createOscillator();
        const gain1 = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(659.25, now);
        gain1.gain.setValueAtTime(0.08, now);
        gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc1.connect(gain1);
        gain1.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.5);

        const osc2 = ctx.createOscillator();
        const gain2 = ctx.createGain();
        osc2.type = "sine";
        osc2.frequency.setValueAtTime(880, now + 0.12);
        gain2.gain.setValueAtTime(0.1, now + 0.12);
        gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        osc2.connect(gain2);
        gain2.connect(ctx.destination);
        osc2.start(now + 0.12);
        osc2.stop(now + 0.8);
      } else if (toneType === "cancel") {
        // Descending Tone: F5 (698.46Hz) down to D5 (587.33Hz)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(698.46, now);
        osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.45);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.5);
      } else {
        // Soft Single Sine: C5 (523.25Hz)
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, now);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.4);
      }
    } catch {
      // Audio autoplay policy
    }
  };

  // Toast notification dispatcher
  const addToast = (type: "order" | "cancel" | "enquiry" | "review" | "return" | "settings" | "system", title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [{ id, type, title, message, time: "Just now" }, ...prev.slice(0, 3)]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  };

  const mapAdminOrderRow = useCallback((o: any): any => ({
    ...o,
    id: o.id,
    number: o.orderNumber,
    orderNumber: o.orderNumber,
    customer: o.shippingAddress?.fullName || o.customer?.firstName || o.guestEmail || "Client",
    amount: `${Number(o.totalAmount).toLocaleString()} ${o.currency || "AED"}`,
    method: o.payments?.[0]?.provider || "CARD",
    status: o.status,
    market: o.marketId || o.shippingAddress?.country || o.shippingAddress?.countryCode || "AE",
    date: new Date(o.createdAt).toLocaleDateString("en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
  }), []);

  // Load initial orders and enquiries from live database
  useEffect(() => {
    if (!authSession?.token) return;
    let active = true;
    setOrdersLoadState("loading");
    const fetchLiveDbData = async () => {
      try {
        const token = authSession.token;
        const authHeaders: Record<string, string> = { Authorization: `Bearer ${token}` };
        const [ordersRes, enquiriesRes, bannersRes, sectionsRes, settingsRes, designRes, reviewsRes, returnsRes, auditRes, supportRes] = await Promise.all([
          fetch("/api/v1/admin/orders", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/enquiries", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/banners", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/sections", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/settings", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/design-config", { cache: "no-store" }).catch(() => null),
          fetch("/api/v1/admin/reviews", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/returns", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/audit-logs", { headers: authHeaders }).catch(() => null),
          fetch("/api/v1/admin/support/conversations", { headers: authHeaders }).catch(() => null),
        ]);

        if (ordersRes && ordersRes.ok) {
          const json = await ordersRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setOrders(json.data.map(mapAdminOrderRow));
            setOrdersLoadState("ready");
          } else if (active) {
            setOrdersLoadState("error");
          }
        } else if (active) {
          setOrdersLoadState("error");
        }

        if (enquiriesRes && enquiriesRes.ok) {
          const json = await enquiriesRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setEnquiries(json.data.filter((e: any) => !isMockItem(e)));
            setEnquiryLoadError(null);
          }
        } else if (active) {
          let message = "Messages could not be loaded. Please refresh and try again.";
          if (enquiriesRes?.status === 401) {
            message = "Your administrator session has expired. Please sign in again.";
          } else if (enquiriesRes?.status === 403) {
            message = "Your administrator role cannot view messages. Ask a Super Admin to grant Order Manager access.";
          } else if (!enquiriesRes) {
            message = "The messages service could not be reached. Check the API connection and try again.";
          }
          setEnquiryLoadError(message);
        }

        if (bannersRes && bannersRes.ok) {
          const json = await bannersRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setBanners(json.data);
          }
        }

        if (sectionsRes && sectionsRes.ok) {
          const json = await sectionsRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setSections(json.data);
          }
        }

        if (settingsRes && settingsRes.ok) {
          const json = await settingsRes.json();
          if (json.success && json.data && active) {
            setStoreSettings(json.data);
          }
        }

        if (designRes && designRes.ok) {
          const json = await designRes.json();
          if (json.success && json.data && active) {
            setDesignConfigState(json.data);
          }
        }

        if (reviewsRes && reviewsRes.ok) {
          const json = await reviewsRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setReviews(
              json.data.map((r: any) => ({
                id: r.id,
                customer: r.customer ? `${r.customer.firstName} ${r.customer.lastName || ""}`.trim() : "Collector",
                email: r.customer?.email,
                product: r.product?.nameEn || "Fragrance Bottle",
                rating: r.rating,
                review: r.body,
                title: r.title,
                longevity: r.longevityRating || 4,
                sillage: r.sillageRating || 4,
                isVerifiedPurchase: r.isVerifiedPurchase,
                status: r.status,
                date: new Date(r.createdAt).toLocaleDateString("en-GB", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                }),
              }))
            );
          }
        }

        if (returnsRes && returnsRes.ok) {
          const json = await returnsRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setReturns(json.data.map(mapReturnRow));
          }
        }

        if (supportRes && supportRes.ok) {
          const json = await supportRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setSupportUnreadCount(
              json.data.reduce((sum: number, c: any) => sum + Number(c.unreadForAdmin || 0), 0)
            );
          }
        }

        if (auditRes && auditRes.ok) {
          const json = await auditRes.json();
          if (json.success && Array.isArray(json.data) && active) {
            setAuditLogs(
              json.data.map((a: any) => ({
                action: a.action,
                res: typeof a.diff === "string" ? a.diff : JSON.stringify(a.diff || a.resourceType),
                user: a.adminUser?.email || "superadmin@muschio.luxury",
                time: new Date(a.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              }))
            );
          }
        }
      } catch (err) {
        console.warn("Could not load initial live admin data:", err);
        if (active) setOrdersLoadState((current) => current === "loading" ? "error" : current);
      }
    };

    fetchLiveDbData();
    return () => {
      active = false;
    };
  }, [authSession?.token]);

  // Foreground-only order updates. A 15-second cadence keeps operations current
  // without running the previous high-frequency global poll on every admin tab.
  useEffect(() => {
    if (!isLiveActive || !authSession?.token) return;

    let isCancelled = false;

    const executePoll = async () => {
      if (isCancelled || isPollingBusyRef.current) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      const currentToken = authSessionRef.current?.token;
      if (!currentToken) return;

      isPollingBusyRef.current = true;
      try {
        const res = await fetch(`/api/v1/admin/orders/live?since=${encodeURIComponent(lastPollTimeRef.current)}`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${currentToken}` },
        });

        if (res.status === 401) {
          console.warn("Live order polling was unauthorized; keeping the admin session active.");
          pollerFailuresRef.current = 0;
          return;
        }

        if (!res.ok) {
          pollerFailuresRef.current += 1;
          return;
        }

        const json = await res.json();
        if (!json.success || !json.data) return;

        pollerFailuresRef.current = 0;

        const { events, orders: newOrders, counters, serverTime } = json.data;
        if (Array.isArray(events) && events.some((event: any) => typeof event.eventName === "string" && event.eventName.startsWith("ORDER_"))) {
          void refreshDashboardMetrics();
        }
        if (serverTime) {
          lastPollTimeRef.current = serverTime;
        }

        if (counters && typeof counters.totalOrders === "number") {
          setDashboardMetrics((prev) => ({ ...(prev || {}), totalOrders: counters.totalOrders }));
        }

        if (Array.isArray(events) && events.length > 0) {
          setLiveEvents((prev) => [...events.map((e: any) => ({ ...e, read: false })), ...prev].slice(0, 50));

          events.forEach((evt: any) => {
            const p = evt.payload || {};
            const eventStatus =
              p.newStatus ||
              (evt.eventName === "ORDER_CANCELLED"
                ? "CANCELLED"
                : evt.eventName.startsWith("ORDER_") && evt.eventName !== "ORDER_CREATED"
                  ? evt.eventName.slice("ORDER_".length)
                  : null);

            if (p.orderNumber && eventStatus) {
              setOrders((prev) =>
                prev.map((order) =>
                  order.number === p.orderNumber || order.orderNumber === p.orderNumber
                    ? { ...order, status: eventStatus }
                    : order,
                ),
              );
            }

            if (evt.eventName === "ORDER_CREATED") {
              playLuxuryChime("order");
              addToast(
                "order",
                "New Order Received",
                `${p.orderNumber || "Order"} • ${p.totalAmount ? Number(p.totalAmount).toLocaleString() : ""} ${p.currency || "AED"} (${p.customerName || "Client"})`
              );
            } else if (evt.eventName === "ORDER_CANCELLED") {
              playLuxuryChime("cancel");
              addToast(
                "cancel",
                "Order Cancelled",
                `${p.orderNumber || "Order"} cancelled: ${p.reason || "Client/Admin update"}`
              );
            } else if (evt.eventName === "ENQUIRY_CREATED") {
              playLuxuryChime("enquiry");
              addToast(
                "enquiry",
                "New VIP Concierge Enquiry",
                `${p.name || "Client"}: ${p.subject || "Fragrance Consultation"}`
              );
              setEnquiries((prev) => [
                {
                  id: evt.id,
                  aggregateId: evt.aggregateId,
                  ...p,
                },
                ...prev,
              ]);
            }
          });
        }

        if (Array.isArray(newOrders) && newOrders.length > 0) {
          setOrders((prev) => {
            const map = new Map<string, any>();
            newOrders.forEach((o: any) => map.set(o.id, mapAdminOrderRow(o)));
            prev.forEach((o) => {
              if (!map.has(o.id)) map.set(o.id, o);
            });
            return Array.from(map.values());
          });
        }
      } catch {
        pollerFailuresRef.current += 1;
      } finally {
        isPollingBusyRef.current = false;
      }
    };

    const timer = setInterval(() => void executePoll(), 15000);

    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === "visible") {
        pollerFailuresRef.current = 0;
        void executePoll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityOrOnline);
    window.addEventListener("online", handleVisibilityOrOnline);

    return () => {
      isCancelled = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityOrOnline);
      window.removeEventListener("online", handleVisibilityOrOnline);
    };
  }, [isLiveActive, isAudioEnabled, authSession?.token, refreshDashboardMetrics]);

  // 4. RETURNS & SUPPORT CHAT
  const [returns, setReturns] = usePersistentState<AdminReturnRow[]>("returns", []);
  const [supportUnreadCount, setSupportUnreadCount] = useState<number>(0);

  const mapReturnRow = useCallback((r: any): AdminReturnRow => {
    const firstItem = r.items?.[0];
    const prodName = firstItem?.orderItem?.variant?.product?.nameEn || firstItem?.orderItem?.productNameEn || "Fragrance Bottle";
    const disposition = firstItem?.inspection?.disposition || (r.status === "COMPLETED" ? "RESTOCK_SELLABLE" : "PENDING_INSPECTION");
    const condition = firstItem?.inspection?.condition || "PENDING";
    const itemsSummary = Array.isArray(r.items)
      ? r.items.map((it: any) => ({
          id: it.id,
          name: it.orderItem?.variant?.product?.nameEn || it.orderItem?.productNameEn || "Fragrance",
          quantity: Number(it.quantity || 1),
          unitPrice: Number(it.orderItem?.unitPrice || 0),
          condition: it.inspection?.condition,
          disposition: it.inspection?.disposition,
        }))
      : [];
    const maxReturnValue = itemsSummary.reduce((sum: number, it: any) => sum + it.unitPrice * it.quantity, 0);
    return {
      id: r.id,
      number: r.returnNumber,
      orderId: r.orderId,
      orderNumber: r.order?.orderNumber || (r.orderId ? `MSC-ORD-${r.orderId.slice(-6).toUpperCase()}` : "MSC-ORD"),
      customer: r.customer ? `${r.customer.firstName || ""} ${r.customer.lastName || ""}`.trim() : r.order?.shippingAddress?.fullName || "Client",
      item: prodName,
      itemsCount: itemsSummary.length,
      itemsSummary,
      reason: r.reason,
      requestedAction: r.requestedAction || "REFUND",
      refundAmount: r.metadata?.approvedRefundAmount || r.refundAmount || maxReturnValue || r.order?.totalAmount || null,
      maxReturnValue,
      trackingNumber: r.metadata?.pickup?.trackingNumber || r.trackingNumber || `UAE-RET-${r.returnNumber?.slice(-6) || "PENDING"}`,
      condition,
      disposition,
      status: r.status,
      rawOrder: r.order,
      metadata: r.metadata || {},
      date: new Date(r.createdAt).toLocaleDateString("en-GB", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    };
  }, []);

  const refreshReturnsList = useCallback(async () => {
    if (!authSession?.token) return;
    const res = await fetch("/api/v1/admin/returns", {
      headers: { Authorization: `Bearer ${authSession.token}` },
    }).catch(() => null);
    if (res && res.ok) {
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setReturns(json.data.map(mapReturnRow));
      }
    }
  }, [authSession?.token, mapReturnRow, setReturns]);

  const refreshOrdersList = useCallback(async () => {
    if (!authSession?.token) return;
    setOrdersLoadState("loading");
    const res = await fetch("/api/v1/admin/orders", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${authSession.token}` },
    }).catch(() => null);
    const json = res?.ok ? await res.json().catch(() => null) : null;
    if (json?.success && Array.isArray(json.data)) {
      setOrders(json.data.map(mapAdminOrderRow));
      setOrdersLoadState("ready");
    } else {
      setOrdersLoadState("error");
    }
  }, [authSession?.token, mapAdminOrderRow, setOrders]);

  useEffect(() => {
    if (activeTab === "orders" && authSession?.token) {
      void refreshOrdersList();
    }
  }, [activeTab, authSession?.token, refreshOrdersList]);

  useEffect(() => {
    if (activeTab === "returns" && authSession?.token) {
      void refreshReturnsList();
    }
  }, [activeTab, authSession?.token, refreshReturnsList]);

  // 5. REVIEWS
  const [reviews, setReviews] = usePersistentState<any[]>("reviews", []);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<string>("ALL");
  const [reviewSearch, setReviewSearch] = useState<string>("");

  // 6. BANNERS
  const [banners, setBanners] = usePersistentState<BannerItem[]>("banners", []);

  // 7. HOMEPAGE SECTIONS (strictly loaded from backend API; never pre-seeded from code)
  const [sections, setSections] = usePersistentState<HomepageSectionItem[]>("sections", []);
  const [editingCarouselSection, setEditingCarouselSection] = useState<string | null>(null);
  const [editingContentSection, setEditingContentSection] = useState<string | null>(null);
  const [savingCarouselSection, setSavingCarouselSection] = useState(false);

  // 8. SOCIAL & STOREFRONT SETTINGS
  const [storeSettings, setStoreSettings] = usePersistentState<StoreSettings>("settings", {
    instagramUrl: "",
    instagramHandle: "",
    whatsappPhone: "",
    whatsappNumber: "",
    whatsappDefaultMsg: "",
    tiktokUrl: "",
    tiktokHandle: "",
    twitterUrl: "",
    twitterHandle: "",
    youtubeUrl: "",
    conciergeEmail: "",
    conciergePhone: "",
    announcementBarEn: "",
    announcementBarAr: "",
    freeShippingThreshold: 0,
    footerTaglineEn: "",
    footerTaglineAr: "",
    footerRegionsEn: "",
    footerRegionsAr: "",
    footerSocialTitleEn: "Social Media",
    footerSocialTitleAr: "الحسابات الرسمية",
    footerCollectionTitleEn: "Shop",
    footerCollectionTitleAr: "المجموعة",
    footerHousesTitleEn: "Brands",
    footerHousesTitleAr: "دور العطور",
    footerCareTitleEn: "Help & Contact",
    footerCareTitleAr: "خدمة العملاء والكونسيرج",
    footerCopyrightEn: "All Rights Reserved.",
    footerCopyrightAr: "جميع الحقوق محفوظة.",
  });

  const [settingsFeedback, setSettingsFeedback] = useState("");

  // 9. AUDIT LOGS
  const [auditLogs, setAuditLogs] = usePersistentState<AuditLogItem[]>("audit", []);

  const addAuditLog = (action: string, res: string) => {
    const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setAuditLogs((prev) => [{ action, res, user: authSession?.user?.email || "superadmin@muschio.luxury", time }, ...prev.slice(0, 49)]);
    try {
      const token = authSession?.token;
      fetch("/api/v1/admin/audit-logs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action, diff: res }),
      }).catch(() => null);
    } catch { }
  };

  // Banner form state
  const [bannerSlotFilter, setBannerSlotFilter] = useState<string>("ALL");
  const [showBannerForm, setShowBannerForm] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerItem | null>(null);
  const [bannerSaveError, setBannerSaveError] = useState<string | null>(null);
  const buildDefaultBannerForm = (): BannerFormState => ({
    slot: "HERO_SLIDER",
    eyebrowEn: "",
    eyebrowAr: "",
    titleEn: "",
    titleAr: "",
    subtitleEn: "",
    subtitleAr: "",
    ctaTextEn: "",
    ctaTextAr: "",
    ctaUrl: "",
    secondaryCtaTextEn: "",
    secondaryCtaTextAr: "",
    secondaryCtaUrl: "",
    imageUrl: "",
    mobileImageUrl: "",
    overlayLabelEn: "",
    overlayLabelAr: "",
    sortOrder: 0,
    isActive: true,
    startsAt: "",
    endsAt: "",
    mobileImagePosition: "BOTTOM",
    desktopImagePosition: "RIGHT",
    showOnMobile: true,
    showOnDesktop: true,
    showHeadline: true,
    showEyebrow: true,
    showSubtitle: true,
    showOverlayBadge: true,
    contentLayout: "SPLIT",
    contentAlignment: "START",
    splitRatio: "40_60",
    bannerSize: "LARGE",
    bannerWidth: "CONTAINED",
    imageFit: "COVER",
    desktopAspect: "AUTO",
    mobileAspect: "AUTO",
    desktopHeightPx: null,
    mobileHeightPx: null,
    bannerPadding: "BALANCED",
    showBorder: false,
    borderRadius: "NONE",
    surfaceTone: "DEFAULT",
    headlineSize: "LG",
    overlayHorizontal: "START",
    overlayVertical: "BOTTOM",
    overlayTone: "LIGHT",
    overlayBackdrop: false,
    overlayGradient: true,
    bannerLinkUrl: "",
    primaryButtonStyle: "SOLID",
    secondaryButtonStyle: "OUTLINE",
    buttonPlacement: "COPY",
    primaryButtonPlacement: "COPY",
    secondaryButtonPlacement: "COPY",
  });
  const [bannerForm, setBannerForm] = useState<BannerFormState>(buildDefaultBannerForm);
  const [isGlobalHeroDesign, setIsGlobalHeroDesign] = useState(false);
  const [globalHeroDesign, setGlobalHeroDesign] = useState<GlobalHeroDesign | null>(null);

  useEffect(() => {
    if (!authSession?.token) { setGlobalHeroDesign(null); return; }
    let cancelled = false;
    fetch("/api/v1/admin/banners/hero-design", { headers: { Authorization: `Bearer ${authSession.token}` } })
      .then((r) => r.ok ? r.json() : null)
      .then((result) => { if (!cancelled && result?.success) setGlobalHeroDesign(GlobalHeroDesignSchema.parse(result.data)); })
      .catch(() => null);
    return () => { cancelled = true; };
  }, [authSession?.token]);

  const resetBannerForm = () => {
    setIsGlobalHeroDesign(false);
    setBannerForm(buildDefaultBannerForm());
    setBannerSaveError(null);
    setEditingBanner(null);
    setShowBannerForm(false);
  };

  const handleOpenAddBanner = () => {
    resetBannerForm();
    setBannerForm({ ...buildDefaultBannerForm(), ...globalHeroDesign });
    setActiveTab("banners");
    setShowBannerForm(true);
  };

  const handleOpenEditBanner = (b: BannerItem) => {
    setIsGlobalHeroDesign(false);
    setBannerSaveError(null);
    setEditingBanner(b);
    setBannerForm({
      slot: b.slot,
      eyebrowEn: b.eyebrowEn || "",
      eyebrowAr: b.eyebrowAr || "",
      titleEn: b.titleEn || "",
      titleAr: b.titleAr || "",
      subtitleEn: b.subtitleEn || "",
      subtitleAr: b.subtitleAr || "",
      ctaTextEn: b.ctaTextEn || "",
      ctaTextAr: b.ctaTextAr || "",
      ctaUrl: b.ctaUrl || "",
      secondaryCtaTextEn: b.secondaryCtaTextEn || "",
      secondaryCtaTextAr: b.secondaryCtaTextAr || "",
      secondaryCtaUrl: b.secondaryCtaUrl || "",
      imageUrl: b.imageUrl || "",
      mobileImageUrl: b.mobileImageUrl || "",
      overlayLabelEn: b.overlayLabelEn || "",
      overlayLabelAr: b.overlayLabelAr || "",
      sortOrder: typeof b.sortOrder === "number" ? b.sortOrder : 0,
      isActive: b.isActive !== false,
      startsAt: b.startsAt || "",
      endsAt: b.endsAt || "",
      mobileImagePosition: b.mobileImagePosition || "BOTTOM",
      desktopImagePosition: b.desktopImagePosition || (b.slot === "CAMPAIGN_MID" ? "LEFT" : "RIGHT"),
      showOnMobile: b.showOnMobile !== false,
      showOnDesktop: b.showOnDesktop !== false,
      showHeadline: b.showHeadline !== false,
      showEyebrow: b.showEyebrow !== false,
      showSubtitle: b.showSubtitle !== false,
      showOverlayBadge: b.showOverlayBadge !== false,
      contentLayout: b.contentLayout ?? "SPLIT",
      contentAlignment: b.contentAlignment ?? (b.slot === "PROMO_STRIP" ? "CENTER" : "START"),
      splitRatio: b.splitRatio ?? "40_60",
      bannerSize: b.bannerSize ?? (b.slot === "CAMPAIGN_MID" ? "MEDIUM" : "LARGE"),
      bannerWidth: b.bannerWidth ?? (b.slot === "PROMO_STRIP" ? "FULL_WIDTH" : "CONTAINED"),
      imageFit: b.imageFit ?? "COVER",
      desktopAspect: b.desktopAspect ?? "AUTO",
      mobileAspect: b.mobileAspect ?? "AUTO",
      desktopHeightPx: typeof b.desktopHeightPx === "number" ? b.desktopHeightPx : null,
      mobileHeightPx: typeof b.mobileHeightPx === "number" ? b.mobileHeightPx : null,
      bannerPadding: b.bannerPadding ?? (b.slot === "PROMO_STRIP" ? "COMPACT" : "BALANCED"),
      showBorder: b.showBorder ?? false,
      borderRadius: b.borderRadius ?? "NONE",
      surfaceTone: b.surfaceTone ?? (b.slot === "PROMO_STRIP" ? "MUTED" : "DEFAULT"),
      headlineSize: b.headlineSize ?? (b.slot === "PROMO_STRIP" ? "MD" : "LG"),
      overlayHorizontal: b.overlayHorizontal ?? "START",
      overlayVertical: b.overlayVertical ?? "BOTTOM",
      overlayTone: b.overlayTone ?? "LIGHT",
      overlayBackdrop: Boolean(b.overlayBackdrop),
      overlayGradient: b.overlayGradient !== false,
      bannerLinkUrl: b.bannerLinkUrl || "",
      primaryButtonStyle: b.primaryButtonStyle ?? "SOLID",
      secondaryButtonStyle: b.secondaryButtonStyle ?? "OUTLINE",
      buttonPlacement: b.buttonPlacement ?? "COPY",
      primaryButtonPlacement: b.primaryButtonPlacement ?? b.buttonPlacement ?? "COPY",
      secondaryButtonPlacement: b.secondaryButtonPlacement ?? b.buttonPlacement ?? "COPY",
    });
    setShowBannerForm(true);
  };

  const handleOpenGlobalHeroDesign = async () => {
    try {
      const response = await fetch("/api/v1/admin/banners/hero-design", { headers: { Authorization: `Bearer ${authSession?.token}` } });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error?.message || "Could not load hero design.");
      const design = GlobalHeroDesignSchema.parse(result.data);
      const example = banners.find((b) => b.slot === "HERO_SLIDER");
      if (example) handleOpenEditBanner(example);
      else setBannerForm({ ...buildDefaultBannerForm(), titleEn: "Hero preview", ctaTextEn: "Shop", ctaUrl: "/shop" });
      setGlobalHeroDesign(design);
      setBannerForm((form) => ({ ...form, ...design, slot: "HERO_SLIDER" }));
      setBannerSaveError(null);
      setIsGlobalHeroDesign(true);
      setShowBannerForm(true);
    } catch (err: any) { addToast("cancel", "Could Not Load Design", err?.message); }
  };

  const handleSaveGlobalHeroDesign = async () => {
    setIsSavingBanner(true);
    setBannerSaveError(null);
    try {
      const design = GlobalHeroDesignSchema.parse(bannerForm);
      const response = await fetch("/api/v1/admin/banners/hero-design", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${authSession?.token}` },
        body: JSON.stringify(design),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error?.message || "Could not save hero design.");
      const saved = GlobalHeroDesignSchema.parse(result.data);
      setGlobalHeroDesign(saved);
      setBanners((rows) => rows.map((b) => b.slot === "HERO_SLIDER" ? { ...b, ...saved } : b));
      resetBannerForm();
      addToast("system", "Hero Design Saved", "The shared design applies to all current and future hero slides.");
    } catch (err: any) { setBannerSaveError(err?.message || "Could not save hero design."); }
    finally { setIsSavingBanner(false); }
  };

  const promptDeleteBanner = (banner: BannerItem) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Banner",
      itemId: banner.id,
      itemName: banner.titleEn || banner.slot,
      warning: "This promotional banner will be immediately removed from the live storefront.",
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const authHeaders: Record<string, string> = {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          };
          const res = await fetch(`/api/v1/admin/banners/${banner.id}`, {
            method: "DELETE",
            headers: authHeaders,
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Server rejected banner deletion");
          }
          setBanners((prev) => prev.filter((b) => b.id !== banner.id));
          addAuditLog("BANNER_DELETED", `Banner ${banner.id}`);
          addToast("system", "Banner Removed", `Banner "${banner.titleEn || banner.slot}" was removed from database.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (e: any) {
          console.error("Error deleting banner:", e);
          addToast("cancel", "Deletion Failed", e?.message || "Failed to delete banner from database. Record preserved.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const deleteBanner = async (id: string) => {
    const banner = banners.find((b) => b.id === id);
    promptDeleteBanner(banner || ({ id, slot: "BANNER", titleEn: "Promotional Banner" } as any));
  };

  const handleSaveBanner = async () => {
    setBannerSaveError(null);
    if (!bannerForm.titleEn?.trim()) {
      const msg = "Please enter a banner headline / title (English).";
      setBannerSaveError(msg);
      addToast("cancel", "Title Required", msg);
      return;
    }
    const needsArtwork = bannerForm.slot === "HERO_SLIDER" || bannerForm.slot === "CAMPAIGN_MID";
    if (needsArtwork && !bannerForm.imageUrl?.trim()) {
      const msg = "Please upload or provide a desktop banner image URL.";
      setBannerSaveError(msg);
      addToast("cancel", "Image Required", msg);
      return;
    }

    setIsSavingBanner(true);
    const resolvedImageUrl = bannerForm.imageUrl?.trim() || "";
    const payload = {
      ...bannerForm,
      titleEn: bannerForm.titleEn.trim(),
      titleAr: bannerForm.titleAr?.trim() || bannerForm.titleEn.trim(),
      subtitleEn: bannerForm.subtitleEn?.trim() || "",
      subtitleAr: bannerForm.subtitleAr?.trim() || bannerForm.subtitleEn?.trim() || "",
      eyebrowEn: bannerForm.eyebrowEn?.trim() || "",
      eyebrowAr: bannerForm.eyebrowAr?.trim() || bannerForm.eyebrowEn?.trim() || "",
      ctaTextEn: bannerForm.ctaTextEn?.trim() || "",
      ctaTextAr: bannerForm.ctaTextAr?.trim() || "",
      ctaUrl: bannerForm.ctaUrl?.trim() || "",
      secondaryCtaTextEn: bannerForm.secondaryCtaTextEn.trim(),
      secondaryCtaTextAr: bannerForm.secondaryCtaTextAr.trim(),
      secondaryCtaUrl: bannerForm.secondaryCtaUrl.trim(),
      imageUrl: resolvedImageUrl,
      mobileImageUrl: bannerForm.mobileImageUrl?.trim() || "",
      overlayLabelEn: bannerForm.overlayLabelEn?.trim() || "",
      overlayLabelAr: bannerForm.overlayLabelAr?.trim() || "",
      sortOrder: Number.isFinite(Number(bannerForm.sortOrder)) ? Math.trunc(Number(bannerForm.sortOrder)) : 0,
      desktopHeightPx: bannerForm.desktopHeightPx ? Math.min(1000, Math.max(120, Math.trunc(Number(bannerForm.desktopHeightPx)))) : null,
      mobileHeightPx: bannerForm.mobileHeightPx ? Math.min(900, Math.max(120, Math.trunc(Number(bannerForm.mobileHeightPx)))) : null,
      isActive: bannerForm.isActive !== false,
      startsAt: bannerForm.startsAt?.trim() ? bannerForm.startsAt.trim() : null,
      endsAt: bannerForm.endsAt?.trim() ? bannerForm.endsAt.trim() : null,
    };

    try {
      const token = authSession?.token;
      const authHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };

      if (editingBanner) {
        const res = await fetch(`/api/v1/admin/banners/${editingBanner.id}`, {
          method: "PATCH",
          headers: authHeaders,
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          throw new Error(errData?.error?.message || errData?.message || "Server rejected banner update");
        }
        const json = await res.json();
        if (json.success && json.data) {
          setBanners((prev) =>
            prev.map((b) => (b.id === editingBanner.id ? json.data : b))
          );
        } else {
          setBanners((prev) =>
            prev.map((b) => (b.id === editingBanner.id ? { ...b, ...payload, startsAt: payload.startsAt || "", endsAt: payload.endsAt || "" } : b))
          );
        }
        addAuditLog("BANNER_UPDATED", `${payload.slot} ${editingBanner.id}`);
        addToast("system", "Banner Updated", "Banner changes saved to live database.");
      } else {
        const res = await fetch("/api/v1/admin/banners", {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          throw new Error(errData?.error?.message || errData?.message || "Server rejected banner creation");
        }
        const json = await res.json();
        if (json.success && json.data) {
          setBanners((prev) => [...prev, json.data]);
        } else {
          const newBanner: BannerItem = {
            id: `bnr-${Date.now()}`,
            ...payload,
            startsAt: payload.startsAt || "",
            endsAt: payload.endsAt || "",
            sortOrder: banners.filter((b) => b.slot === payload.slot).length,
            isActive: true,
          };
          setBanners((prev) => [...prev, newBanner]);
        }
        addAuditLog("BANNER_CREATED", `${payload.slot} banner published`);
        addToast("system", "Banner Published", "New promotional banner published to storefront.");
      }
      resetBannerForm();
    } catch (e: any) {
      const msg = e?.message || "Failed to communicate with banner service.";
      setBannerSaveError(msg);
      addToast("cancel", "Save Error", msg);
    } finally {
      setIsSavingBanner(false);
    }
  };

  const toggleBannerActive = async (id: string) => {
    const current = banners.find((banner) => banner.id === id);
    if (!current) return;
    try {
      const token = authSession?.token;
      const authHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch(`/api/v1/admin/banners/${id}/toggle`, {
        method: "POST",
        headers: authHeaders,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error?.message || "Could not update banner status.");
      setBanners((prev) => prev.map((banner) => banner.id === id ? json.data : banner));
      addToast("system", "Banner Updated", `${current.titleEn} is now ${json.data.isActive ? "active" : "inactive"}.`);
      addAuditLog("BANNER_TOGGLE", `Banner ${id} ${json.data.isActive ? "activated" : "deactivated"}`);
    } catch (e: any) {
      addToast("cancel", "Update Failed", e?.message || "Could not update banner status.");
    }
  };

  const saveSectionContent = async (draft: EditableSectionContent) => {
    setSavingCarouselSection(true);
    try {
      const res = await fetch(`/api/v1/admin/sections/${draft.sectionType}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
        },
        body: JSON.stringify(draft),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error?.message || "Could not save section content.");
      setSections((current) => current.map((section) => section.sectionType === draft.sectionType ? json.data : section));
      setEditingContentSection(null);
      addToast("system", "Section Updated", `${SECTION_LABELS[draft.sectionType] || draft.sectionType} saved.`);
      addAuditLog("HOMEPAGE_SECTION_UPDATED", draft.sectionType);
    } catch (error: any) {
      addToast("cancel", "Save Error", error?.message || "Could not save section content.");
    } finally {
      setSavingCarouselSection(false);
    }
  };

  const saveCarouselSection = async (draft: EditableCarouselSection) => {
    setSavingCarouselSection(true);
    try {
      const res = await fetch("/api/v1/admin/sections", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
        },
        body: JSON.stringify({
          sectionType: draft.sectionType,
          titleEn: draft.titleEn,
          titleAr: draft.titleAr,
          isVisible: draft.isVisible,
          config: draft.config || {},
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error?.message || "Could not save section settings.");
      setSections((current) => current.map((section) => section.sectionType === draft.sectionType ? json.data : section));
      setEditingCarouselSection(null);
      addToast("system", "Homepage Updated", `${SECTION_LABELS[draft.sectionType] || draft.sectionType} settings saved.`);
      addAuditLog("HOMEPAGE_SECTION_UPDATED", draft.sectionType);
    } catch (error: any) {
      addToast("cancel", "Save Error", error?.message || "Could not save section settings.");
    } finally {
      setSavingCarouselSection(false);
    }
  };

  // Section ordering with non-undefined array items and API persistence
  const saveSectionsOrder = async (updatedList: HomepageSectionItem[]) => {
    try {
      const token = authSession?.token;
      const authHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const ordering = updatedList.map((s, idx) => ({
        sectionType: s.sectionType,
        sortOrder: idx,
      }));
      const res = await fetch("/api/v1/admin/sections/reorder", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ ordering }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !Array.isArray(json.data)) throw new Error(json?.error?.message || "Could not save section order.");
      setSections(json.data);
      addToast("order", "Storefront Reordered", "Homepage section order saved to live database.");
    } catch (e: any) {
      addToast("cancel", "Reorder Failed", e?.message || "Could not save section order.");
    }
  };

  const moveSectionUp = (idx: number) => {
    if (idx === 0) return;
    const next = [...sections];
    [next[idx - 1], next[idx]] = [next[idx]!, next[idx - 1]!];
    void saveSectionsOrder(next.map((s, i) => ({ ...s, sortOrder: i })));
    addAuditLog("HOMEPAGE_SECTION_REORDER", `Section index ${idx} moved up`);
  };

  const moveSectionDown = (idx: number) => {
    if (idx >= sections.length - 1) return;
    const next = [...sections];
    [next[idx], next[idx + 1]] = [next[idx + 1]!, next[idx]!];
    void saveSectionsOrder(next.map((s, i) => ({ ...s, sortOrder: i })));
    addAuditLog("HOMEPAGE_SECTION_REORDER", `Section index ${idx} moved down`);
  };

  const toggleSectionVisible = async (idOrType: string) => {
    const targetSection = sections.find((s) => s.id === idOrType || s.sectionType === idOrType);
    if (!targetSection) return;
    const newVisible = !targetSection.isVisible;
    const sectionType = targetSection.sectionType;

    try {
      const token = authSession?.token;
      const authHeaders: Record<string, string> = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      };
      const res = await fetch(`/api/v1/admin/sections/${sectionType}/toggle`, {
        method: "POST",
        headers: authHeaders,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error?.message || "Could not change section visibility.");
      setSections((prev) => prev.map((section) => section.sectionType === sectionType ? json.data : section));
      addToast("order", "Section Visibility Changed", `${SECTION_LABELS[sectionType] || sectionType} is now ${newVisible ? "visible" : "hidden"}`);
      addAuditLog("HOMEPAGE_SECTION_VISIBILITY", `Section ${sectionType} set to ${newVisible ? "visible" : "hidden"}`);
    } catch (e: any) {
      addToast("cancel", "Update Failed", e?.message || "Could not change section visibility.");
    }
  };

  const deleteSection = async (sectionType: string) => {
    try {
      const res = await fetch(`/api/v1/admin/sections/${sectionType}`, {
        method: "DELETE",
        headers: {
          ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
        },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error?.message || "Could not remove section.");
      setSections((prev) => prev.filter((section) => section.sectionType !== sectionType));
      addToast("order", "Section Removed", `${SECTION_LABELS[sectionType] || sectionType} removed from homepage.`);
      addAuditLog("HOMEPAGE_SECTION_DELETED", sectionType);
    } catch (e: any) {
      addToast("cancel", "Delete Failed", e?.message || "Could not remove section.");
    }
  };

  const createSection = async (sectionType: string) => {
    try {
      const res = await fetch("/api/v1/admin/sections", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
        },
        body: JSON.stringify({
          sectionType,
          titleEn: SECTION_LABELS[sectionType] || sectionType,
          titleAr: SECTION_LABELS[sectionType] || sectionType,
          sortOrder: sections.length,
          isVisible: false,
          config: {},
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success || !json.data) throw new Error(json?.error?.message || "Could not create section.");
      setSections((prev) => [...prev.filter((s) => s.sectionType !== sectionType), json.data]);
      addToast("system", "Section Added", `${SECTION_LABELS[sectionType] || sectionType} added as hidden. Publish when ready.`);
      addAuditLog("HOMEPAGE_SECTION_CREATED", sectionType);
    } catch (e: any) {
      addToast("cancel", "Create Failed", e?.message || "Could not create section.");
    }
  };

  // Product Actions
  const handleOpenAddProduct = () => {
    setEditingProductId(null);
    setProductForm({
      sku: "",
      name: "",
      nameAr: "",
      brand: brands[0]?.name || "Amouage",
      scentFamily: "Woody Amber",
      perfumer: "",
      perfumerBio: "",
      concentration: "EXTRAIT_DE_PARFUM",
      volumeMl: 100,
      price: "",
      imageUrl: "",
      images: [] as string[],
      stock: 20,
      testerStock: 2,
      warehouse: "DXB-MAIN",
      topNotes: "",
      heartNotes: "",
      baseNotes: "",
      descriptionEn: "",
      descriptionAr: "",
      metaTitle: "",
      metaDescription: "",
      status: "PUBLISHED",
      isFeatured: false,
      tagIds: [] as string[],
      scentProfileIds: [] as string[],
      variants: [
        {
          id: `var-${Date.now()}-1`,
          sku: "",
          volume: 100,
          volumeMl: 100,
          basePrice: 1850,
          regularPrice: 1850,
          originalPrice: 1850,
          price: 1590,
          discountPrice: 1590,
          salePrice: 1590,
          stock: 20,
          stockQuantity: 20,
          warehouse: "DXB-MAIN",
          isDefault: true,
        },
      ],
    });
    setShowProductModal(true);
  };

  const toggleSelectAllProducts = () => {
    if (selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filteredProducts.map((p) => p.id));
    }
  };

  const toggleSelectProduct = (id: string) => {
    if (selectedProductIds.includes(id)) {
      setSelectedProductIds(selectedProductIds.filter((pId) => pId !== id));
    } else {
      setSelectedProductIds([...selectedProductIds, id]);
    }
  };

  function normalizeConcentrationKey(val: any): "EXTRAIT_DE_PARFUM" | "EAU_DE_PARFUM" | "EAU_DE_TOILETTE" | "EAU_DE_COLOGNE" | "PARFUM_OIL" | "ATTAR" | "DISCOVERY_SET" {
    if (!val || typeof val !== "string") return "EXTRAIT_DE_PARFUM";
    const upper = val.trim().toUpperCase().replace(/[\s-]+/g, "_");
    if (upper === "PARFUM" || upper === "EXTRAIT" || upper === "EXTRAIT_DE_PARFUM" || upper === "PURE_PARFUM" || upper === "PARFUM_PURE") {
      return "EXTRAIT_DE_PARFUM";
    }
    if (upper === "EDP" || upper === "EAU_DE_PARFUM") {
      return "EAU_DE_PARFUM";
    }
    if (upper === "EDT" || upper === "EAU_DE_TOILETTE") {
      return "EAU_DE_TOILETTE";
    }
    if (upper === "EDC" || upper === "EAU_DE_COLOGNE") {
      return "EAU_DE_COLOGNE";
    }
    if (upper === "OIL" || upper === "PARFUM_OIL" || upper === "PERFUME_OIL") {
      return "PARFUM_OIL";
    }
    if (upper === "ATTAR") {
      return "ATTAR";
    }
    if (upper === "DISCOVERY_SET" || upper === "SET" || upper === "SAMPLE_SET") {
      return "DISCOVERY_SET";
    }
    return "EXTRAIT_DE_PARFUM";
  }

  const handleOpenEditProduct = (p: ProductItem) => {
    if (!p) return;
    setEditingProductId(p.id);

    // Extract product fields with comprehensive property alias support
    const pName = p.name || (p as any).nameEn || (p as any).title || "";
    const pNameAr = p.nameAr || (p as any).name_ar || (p as any).nameArabic || "";
    const pSku = p.sku || (p as any).skuCode || "";
    const pBrand = p.brand || (typeof (p as any).brand === "object" ? (p as any).brand?.name : "") || "Amouage";
    const pScentFamily = p.scentFamily || (typeof (p as any).scentFamily === "object" ? (p as any).scentFamily?.nameEn : "") || "Woody Amber";
    const pConcentration = normalizeConcentrationKey(p.concentration);
    const pVolumeMl = typeof p.volumeMl === "number" ? p.volumeMl : (parseInt(String(p.volumeMl || "100").replace(/[^0-9]/g, "") || "100", 10) || 100);

    // Notes normalization (supports array of strings, comma-separated string, or note objects)
    const normalizeNotes = (notes: any): string[] => {
      if (Array.isArray(notes)) {
        return notes
          .map((n: any) => (typeof n === "string" ? n : n?.nameEn || n?.name || ""))
          .filter(Boolean);
      }
      if (typeof notes === "string") {
        return notes.split(",").map((s) => s.trim()).filter(Boolean);
      }
      return [];
    };

    const topNotesArr = normalizeNotes(p.topNotes);
    const heartNotesArr = normalizeNotes(p.heartNotes);
    const baseNotesArr = normalizeNotes(p.baseNotes);

    const prodImages: string[] = Array.isArray(p.images) && p.images.length > 0
      ? p.images
      : (p.imageUrl ? [p.imageUrl] : []);

    const perfumerStr = p.perfumer || (Array.isArray(p.perfumers) ? p.perfumers.join(", ") : "") || (p as any).nose || "";
    const perfumerBioStr = p.perfumerBio || "";

    // Numeric price clean (handles number, "1,850 AED", "1850", or undefined without throwing)
    const rawPriceClean = p.price !== undefined && p.price !== null
      ? String(p.price).replace(/[^0-9.]/g, "")
      : "";
    const defaultPriceNum = Number(rawPriceClean) || 1000;

    const rawVariants: any[] = Array.isArray(p.variants) && p.variants.length > 0 ? p.variants : [];
    const initialVariants: ProductVariantItem[] = rawVariants.length > 0
      ? rawVariants.map((v, i) => {
        const rawBaseNum = Number(
          v.basePrice ??
          v.regularPrice ??
          v.originalPrice ??
          (typeof v.price === "string" ? Number(v.price.replace(/[^0-9.]/g, "")) : v.price)
        ) || defaultPriceNum;

        const rawSellingNum = Number(
          v.price !== undefined && v.price !== null
            ? (typeof v.price === "string" ? Number(v.price.replace(/[^0-9.]/g, "")) : v.price)
            : (v.discountPrice ?? rawBaseNum)
        ) || rawBaseNum;

        const volNum = typeof v.volume === "number"
          ? v.volume
          : (v.volumeMl || parseInt(String(v.volume || "100").replace(/[^0-9]/g, "") || "100", 10) || 100);

        const stockNum = v.stock !== undefined
          ? Number(v.stock)
          : (v.stockQuantity !== undefined ? Number(v.stockQuantity) : (p.stock || 20));

        const wh = v.warehouse || p.warehouse || "DXB-MAIN";

        return {
          id: v.id || `var-${p.id}-${i}-${Date.now()}`,
          sku: v.sku || (i === 0 ? (pSku || `SKU-${volNum}`) : `${pSku || "SKU"}-${volNum}`),
          volume: volNum,
          volumeMl: volNum,
          basePrice: rawBaseNum,
          regularPrice: rawBaseNum,
          originalPrice: rawBaseNum,
          price: rawSellingNum,
          discountPrice: rawSellingNum < rawBaseNum ? rawSellingNum : null,
          salePrice: rawSellingNum < rawBaseNum ? rawSellingNum : null,
          stock: stockNum,
          stockQuantity: stockNum,
          warehouse: wh,
          isDefault: v.isDefault !== undefined ? Boolean(v.isDefault) : i === 0,
          isSampleVial: Boolean(v.isSampleVial),
        };
      })
      : [
        {
          id: `var-${p.id}-1`,
          sku: pSku || "AMO-INT53-100",
          volume: pVolumeMl,
          volumeMl: pVolumeMl,
          basePrice: defaultPriceNum,
          regularPrice: defaultPriceNum,
          originalPrice: defaultPriceNum,
          price: defaultPriceNum,
          discountPrice: null,
          salePrice: null,
          stock: p.stock !== undefined ? Number(p.stock) : 20,
          stockQuantity: p.stock !== undefined ? Number(p.stock) : 20,
          warehouse: p.warehouse || "DXB-MAIN",
          isDefault: true,
        },
      ];

    const initialForm: typeof productForm = {
      sku: pSku,
      name: pName,
      nameAr: pNameAr,
      brand: pBrand,
      scentFamily: pScentFamily,
      perfumer: perfumerStr,
      perfumerBio: perfumerBioStr,
      concentration: pConcentration,
      volumeMl: pVolumeMl,
      price: rawPriceClean,
      imageUrl: prodImages[0] || p.imageUrl || "",
      images: prodImages,
      stock: p.stock !== undefined ? Number(p.stock) : 20,
      testerStock: p.testerStock !== undefined ? Number(p.testerStock) : 2,
      warehouse: p.warehouse || "DXB-MAIN",
      topNotes: topNotesArr.join(", "),
      heartNotes: heartNotesArr.join(", "),
      baseNotes: baseNotesArr.join(", "),
      descriptionEn: p.descriptionEn || (p as any).description || "",
      descriptionAr: p.descriptionAr || (p as any).descAr || "",
      metaTitle: p.metaTitle || generateProductMetaTitle(pName || "Fragrance", pBrand),
      metaDescription:
        p.metaDescription ||
        generateProductMetaDescription(pName || "Fragrance", pBrand, pConcentration, topNotesArr),
      status: (p.status as any) || "PUBLISHED",
      isFeatured: Boolean(p.isFeatured),
      tagIds: p.tags?.map((t: any) => t.id) || p.tagIds || [],
      scentProfileIds: p.scentProfiles?.map((sp: any) => sp.id) || p.scentProfileIds || [],
      variants: initialVariants,
    };
    openedProductForm.current = initialForm;
    setProductForm(initialForm);
    setShowProductModal(true);
  };

  const handleSaveProduct = async () => {
    const initialForm = openedProductForm.current;
    if (editingProductId && initialForm) {
      const { images, imageUrl, ...otherFields } = productForm;
      const { images: initialImages, imageUrl: initialImageUrl, ...initialOtherFields } = initialForm;
      const galleryChanged = JSON.stringify(images) !== JSON.stringify(initialImages) || imageUrl !== initialImageUrl;
      if (galleryChanged && JSON.stringify(otherFields) === JSON.stringify(initialOtherFields)) {
        setIsSavingProduct(true);
        try {
          const token = authSession?.token;
          const response = await fetch("/api/products", {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ id: editingProductId, images, previousImages: initialImages }),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Unable to save the product gallery.");

          const savedImages = normalizeProductImageUrls(result.images);
          setProducts((previous) => previous.map((item) => item.id === editingProductId
            ? { ...item, images: savedImages, imageUrl: savedImages[0] }
            : item));
          try {
            localStorage.setItem("muschio:catalog-updated", `${editingProductId}:${Date.now()}`);
          } catch {
            // Storefront polling still syncs when browser storage is unavailable.
          }
          addAuditLog("PRODUCT_UPDATED", `${productForm.sku} (${productForm.name}) gallery`);
          addToast("system", "Gallery Updated", "The product gallery was saved.");
          setShowProductModal(false);
          setEditingProductId(null);
        } catch (error) {
          addToast("cancel", "Gallery Save Failed", error instanceof Error ? error.message : "Unable to save the product gallery.");
        } finally {
          setIsSavingProduct(false);
        }
        return;
      }
    }

    if (!productForm.name || !productForm.name.trim()) {
      addToast("cancel", "Validation Error", "Product name (English) is required.");
      return;
    }
    if (!productForm.variants || productForm.variants.length === 0) {
      addToast("cancel", "Validation Error", "At least one volume variant row must be added before saving.");
      return;
    }
    for (let i = 0; i < productForm.variants.length; i++) {
      const v = productForm.variants[i];
      if (!v) continue;
      const vol = typeof v.volume === "number" ? v.volume : Number(String(v.volume).replace(/[^0-9.]/g, ""));
      if (isNaN(vol) || vol <= 0) {
        addToast("cancel", "Validation Error", `Variant #${i + 1}: Volume (ml) must be a positive number greater than 0.`);
        return;
      }
      const sellingPrice = Number(String(v.price ?? 0).replace(/[^0-9.]/g, ""));
      if (isNaN(sellingPrice) || sellingPrice <= 0) {
        addToast("cancel", "Validation Error", `Variant #${i + 1} (${vol}ml): Selling Price must be a positive number greater than 0 AED.`);
        return;
      }
      let basePrice = Number(String(v.basePrice ?? v.regularPrice ?? v.originalPrice ?? sellingPrice).replace(/[^0-9.]/g, ""));
      if (isNaN(basePrice) || basePrice <= 0) {
        basePrice = sellingPrice;
      }
      if (sellingPrice > basePrice) {
        basePrice = sellingPrice;
      }
      const stock = Number(v.stock ?? v.stockQuantity);
      if (isNaN(stock) || stock < 0) {
        addToast("cancel", "Validation Error", `Variant #${i + 1} (${vol}ml): Stock quantity must be 0 or greater.`);
        return;
      }
    }

    let activeVariants = productForm.variants.map((v, i) => {
      const volNum = typeof v.volume === "number" ? v.volume : (Number(String(v.volume).replace(/[^0-9.]/g, "")) || 100);
      const sellingPrice = Number(String(v.price ?? 0).replace(/[^0-9.]/g, "")) || 1000;
      let basePrice = Number(String(v.basePrice ?? v.regularPrice ?? v.originalPrice ?? sellingPrice).replace(/[^0-9.]/g, "")) || sellingPrice;
      if (basePrice < sellingPrice) basePrice = sellingPrice;
      const stock = Number(v.stock ?? v.stockQuantity) >= 0 ? Number(v.stock ?? v.stockQuantity) : 0;
      const warehouse = v.warehouse || productForm.warehouse || "DXB-MAIN";
      const sku = v.sku?.trim() || `${productForm.sku || "SKU"}-${volNum}`;

      return {
        ...v,
        id: v.id || `var-${Date.now()}-${i}`,
        sku,
        volume: volNum,
        volumeMl: volNum,
        basePrice,
        regularPrice: basePrice,
        originalPrice: basePrice,
        price: sellingPrice,
        compareAtPrice: basePrice > sellingPrice ? basePrice : null,
        discountPrice: sellingPrice < basePrice ? sellingPrice : null,
        salePrice: sellingPrice < basePrice ? sellingPrice : null,
        stock,
        stockQuantity: stock,
        warehouse,
      };
    });

    if (activeVariants.length > 0 && !activeVariants.some((v) => v.isDefault)) {
      const first = activeVariants[0];
      if (first) first.isDefault = true;
    }
    const defaultVariant = activeVariants.find((v) => v.isDefault) || activeVariants[0];
    if (!defaultVariant) {
      addToast("cancel", "Validation Error", "Invalid variant configuration.");
      return;
    }
    const primarySku = defaultVariant.sku || productForm.sku || `SKU-${slugify(productForm.name)}`;
    const primaryPrice = `${defaultVariant.price} AED`;
    const primaryVolumeMl = defaultVariant.volumeMl || 100;
    const primaryStock = defaultVariant.stock;

    const prodSlug = slugify(`${productForm.brand}-${productForm.name}`);
    const topNotesArr = productForm.topNotes ? productForm.topNotes.split(",").map((s) => s.trim()).filter(Boolean) : [];
    const heartNotesArr = productForm.heartNotes ? productForm.heartNotes.split(",").map((s) => s.trim()).filter(Boolean) : [];
    const baseNotesArr = productForm.baseNotes ? productForm.baseNotes.split(",").map((s) => s.trim()).filter(Boolean) : [];

    const finalMetaTitle =
      productForm.metaTitle.trim() ||
      generateProductMetaTitle(productForm.name, productForm.brand);
    const finalMetaDesc =
      productForm.metaDescription.trim() ||
      generateProductMetaDescription(
        productForm.name,
        productForm.brand,
        productForm.concentration,
        topNotesArr
      );
    const finalDescEn = productForm.descriptionEn.trim() || productForm.name;
    const finalDescAr = productForm.descriptionAr.trim() || productForm.nameAr || productForm.name;

    const productImages = productForm.images && productForm.images.length > 0
      ? productForm.images
      : (productForm.imageUrl ? [productForm.imageUrl] : ["https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1000&q=85"]);

    const perfumerArray = productForm.perfumer
      ? productForm.perfumer.split(",").map((s) => s.trim()).filter(Boolean)
      : [];

    const normalizedConcentration = normalizeConcentrationKey(productForm.concentration);

    const newP: ProductItem = {
      id: editingProductId || `p-${Date.now()}`,
      sku: primarySku,
      name: productForm.name,
      nameAr: productForm.nameAr || productForm.name,
      slug: prodSlug,
      brand: productForm.brand,
      brandSlug: slugify(productForm.brand),
      scentFamily: productForm.scentFamily || "Woody Amber",
      perfumer: productForm.perfumer.trim() || undefined,
      perfumers: perfumerArray.length > 0 ? perfumerArray : undefined,
      perfumerBio: productForm.perfumerBio.trim() || undefined,
      concentration: normalizedConcentration,
      gender: "UNISEX",
      volumeMl: primaryVolumeMl,
      price: primaryPrice,
      costPrice: "0 AED",
      stock: Number(primaryStock) || 0,
      testerStock: Number(productForm.testerStock) || 0,
      reserved: 0,
      warehouse: productForm.warehouse,
      topNotes: topNotesArr,
      heartNotes: heartNotesArr,
      baseNotes: baseNotesArr,
      descriptionEn: finalDescEn,
      descriptionAr: finalDescAr,
      metaTitle: finalMetaTitle,
      metaDescription: finalMetaDesc,
      imageUrl: productImages[0] || productForm.imageUrl || "https://images.unsplash.com/photo-1547887537-6158d64c35b3?auto=format&fit=crop&w=1000&q=85",
      images: productImages,
      imageAlt: `${productForm.name} by ${productForm.brand} fragrance`,
      status: productForm.status,
      isFeatured: productForm.isFeatured,
      tags: tags.filter((t) => (productForm.tagIds || []).includes(t.id)),
      tagIds: productForm.tagIds || [],
      scentProfiles: scentProfiles.filter((sp) => (productForm.scentProfileIds || []).includes(sp.id)),
      scentProfileIds: productForm.scentProfileIds || [],
      variants: activeVariants,
    };
    // Persist to PostgreSQL through the API
    setIsSavingProduct(true);
    let savedDbProduct: any = null;
    let saveErrorMessage = "";

    try {
      const token = authSession?.token;
      const payload = {
        ...productForm,
        name: productForm.name,
        nameEn: productForm.name,
        nameAr: productForm.nameAr || productForm.name,
        concentration: normalizedConcentration,
        sku: primarySku,
        price: defaultVariant.price,
        volumeMl: primaryVolumeMl,
        stock: primaryStock,
        variants: activeVariants,
        id: editingProductId || undefined,
        productId: editingProductId || undefined,
        scentFamily: productForm.scentFamily || "Woody Amber",
        scentProfileIds: productForm.scentProfileIds || [],
        tagIds: productForm.tagIds || [],
        perfumer: productForm.perfumer.trim() || undefined,
        perfumers: perfumerArray,
        perfumerBio: productForm.perfumerBio.trim() || undefined,
        images: productImages,
        imageUrl: productImages[0] || productForm.imageUrl,
        descriptionEn: finalDescEn,
        descriptionAr: finalDescAr,
        metaTitle: finalMetaTitle,
        metaDescription: finalMetaDesc,
      };

      const res = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const resJson = await res.json();
        savedDbProduct = resJson.product || resJson.data;
      } else {
        const errJson = await res.json().catch(() => null);
        saveErrorMessage = errJson?.error?.message || errJson?.message || errJson?.error || "Error inserting product into PostgreSQL";

        // Validation/conflict responses must be shown, not retried through another writer.
        if (res.status === 404 || res.status === 405 || res.status >= 500) {
          const fallbackRes = await fetch("/api/v1/admin/products", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(payload),
          });
          if (fallbackRes.ok) {
            const fallbackJson = await fallbackRes.json();
            savedDbProduct = fallbackJson.product || fallbackJson.data;
            saveErrorMessage = "";
          } else {
            const fallbackErr = await fallbackRes.json().catch(() => null);
            saveErrorMessage = fallbackErr?.error?.message || fallbackErr?.message || saveErrorMessage;
          }
        }
      }
    } catch (err: any) {
      console.warn("DB product creation network/server error:", err);
      saveErrorMessage = err?.message || "Failed to reach database server.";
    }

    if (saveErrorMessage && !savedDbProduct) {
      setIsSavingProduct(false);
      addToast("cancel", "Product Save Failed", saveErrorMessage);
      return; // Keep modal open so entered data is not lost!
    }

    if (savedDbProduct?.id) {
      newP.id = savedDbProduct.id;
      if (Array.isArray(savedDbProduct.variants)) newP.variants = savedDbProduct.variants;
      try {
        localStorage.setItem("muschio:catalog-updated", `${savedDbProduct.id}:${Date.now()}`);
      } catch {
        // Storefront polling still syncs when browser storage is unavailable.
      }
    }

    if (editingProductId) {
      setProducts((prev) =>
        prev.map((item) =>
          item.id === editingProductId ? { ...item, ...newP, id: editingProductId } : item
        )
      );
      addAuditLog("PRODUCT_UPDATED", `${newP.sku} (${newP.name})`);
      addToast("system", "Product Updated", `"${newP.name}" updated successfully in database.`);
    } else {
      setProducts((prev) => [newP, ...prev]);
      addAuditLog("PRODUCT_CREATED", `${newP.sku} (${newP.name}) [SEO: /product/${newP.slug}]`);
      addToast("system", "Product Created", `"${newP.name}" created and saved to the database.`);
    }

    // The storefront feed contains only published products; keep all admin
    // products in the editor and refresh the server's totals after saving.
    await refreshDashboardMetrics();
    setIsSavingProduct(false);

    setShowProductModal(false);
    setEditingProductId(null);
    setProductForm({
      sku: "",
      name: "",
      nameAr: "",
      brand: "Amouage",
      scentFamily: "Woody Amber",
      perfumer: "",
      perfumerBio: "",
      concentration: "EXTRAIT_DE_PARFUM",
      volumeMl: 100,
      price: "",
      imageUrl: "",
      images: [] as string[],
      stock: 20,
      testerStock: 2,
      warehouse: "DXB-MAIN",
      topNotes: "",
      heartNotes: "",
      baseNotes: "",
      descriptionEn: "",
      descriptionAr: "",
      metaTitle: "",
      metaDescription: "",
      status: "PUBLISHED",
      isFeatured: false,
      tagIds: [] as string[],
      scentProfileIds: [] as string[],
      variants: [
        {
          id: `var-${Date.now()}-1`,
          sku: "",
          volume: "100ml",
          volumeMl: 100,
          price: 1850,
          discountPrice: null,
          stockQuantity: 20,
          isDefault: true,
        },
      ],
    });
  };

  const promptDeleteProduct = (id: string, name: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Product",
      itemId: id,
      itemName: name,
      warning: "This permanently deletes the product and its catalog data. Products linked to order or purchase history cannot be deleted; unpublish those instead.",
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/products/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: {
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Server rejected product deletion");
          }
          const listResponse = await fetch("/api/v1/admin/products", {
            headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            cache: "no-store",
          }).catch(() => null);
          const listBody = await listResponse?.json().catch(() => null);
          if (!listResponse?.ok || !Array.isArray(listBody?.data)) {
            setProductsLoadState("error");
            void refreshDashboardMetrics();
            addToast("system", "Product Changed", "The server changed the product, but its current state could not be confirmed. Refresh the list before another change.");
            setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
            return;
          }
          const remainingProduct = listBody.data.find((product: any) => product.id === id);
          setProducts((prev) => remainingProduct
            ? prev.map((product) => product.id === id ? { ...product, status: remainingProduct.isPublished ? "PUBLISHED" : "DRAFT" } : product)
            : prev.filter((product) => product.id !== id));
          void refreshDashboardMetrics();
          addAuditLog(remainingProduct ? "PRODUCT_UNPUBLISHED" : "PRODUCT_DELETED", `Product ${id} (${name})`);
          addToast("system", remainingProduct ? "Product Unpublished" : "Product Deleted", remainingProduct ? `"${name}" remains in All products as a draft.` : `"${name}" was removed from the database.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("DB product deletion failed:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete product from database. Record preserved.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleDeleteProduct = async (id: string, name: string) => {
    promptDeleteProduct(id, name);
  };

  // Tag Actions (CRUD & Inline Searchable Selector)
  const handleSaveTag = async (tagData: TagItem) => {
    try {
      const token = authSession?.token;
      const isEditing = tags.some((t) => t.id === tagData.id);
      const url = isEditing ? `/api/v1/admin/tags/${tagData.id}` : "/api/v1/admin/tags";
      const method = isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nameEn: tagData.nameEn,
          nameAr: tagData.nameAr,
          slug: tagData.slug,
          description: tagData.description,
          colorHex: tagData.colorHex,
          isFeatured: tagData.isFeatured,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || errJson?.message || "Failed to persist tag to database");
      }

      const json = await res.json();
      const savedTag: TagItem = json.data || tagData;
      setTags((prev) => {
        const exists = prev.some((t) => t.id === savedTag.id);
        if (exists) {
          return prev.map((t) => (t.id === savedTag.id ? { ...t, ...savedTag } : t));
        }
        return [savedTag, ...prev];
      });
      addAuditLog(isEditing ? "TAG_UPDATED" : "TAG_CREATED", `${savedTag.nameEn} (${savedTag.slug})`);
      addToast("system", isEditing ? "Tag Updated" : "Tag Created", `Tag "${savedTag.nameEn}" successfully saved to database.`);
    } catch (err: any) {
      console.error("API tag save failed:", err);
      addToast("cancel", "Tag Save Error", err?.message || "Failed to communicate with tag service.");
      throw err;
    }
  };

  const promptDeleteTag = (tagId: string, tagName: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Tag",
      itemId: tagId,
      itemName: tagName,
      warning: "This tag will be unlinked from all associated fragrance products across the database.",
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/tags/${tagId}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Failed to delete tag from server");
          }
          setTags((prev) => prev.filter((t) => t.id !== tagId));
          addAuditLog("TAG_DELETED", `Tag ${tagName} (${tagId}) deleted`);
          addToast("system", "Tag Deleted", `Tag "${tagName}" has been removed from database.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("Failed to delete tag:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete tag from database. Record preserved.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleDeleteTag = async (tagId: string, tagName: string) => {
    promptDeleteTag(tagId, tagName);
  };

  const handleBulkAssignScentProfiles = async (data: {
    productIds: string[];
    scentProfileIds: string[];
    mode: "add" | "set" | "remove";
  }) => {
    const token = authSession?.token;
    const res = await fetch("/api/v1/admin/scent-profiles/bulk-assign", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.error?.message || err?.message || "Failed to bulk assign scent profiles");
    }
    addToast("system", "Scent Profiles Updated", `Successfully updated scent profiles for ${data.productIds.length} fragrances.`);
    setSelectedProductIds([]);
    void refreshDashboardMetrics();

    // Re-fetch products to display new profiles
    fetch("/api/v1/admin/products", {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((pData) => {
        if (pData?.data && Array.isArray(pData.data)) {
          setProducts((prev) =>
            prev.map((prod) => {
              const updated = pData.data.find((p: any) => p.id === prod.id);
              if (!updated) return prod;
              return {
                ...prod,
                scentProfiles: Array.isArray(updated.scentProfiles)
                  ? updated.scentProfiles.map((psp: any) => psp.scentProfile || psp)
                  : [],
                scentProfileIds: Array.isArray(updated.scentProfiles)
                  ? updated.scentProfiles.map((psp: any) => (psp.scentProfile ? psp.scentProfile.id : psp.id || psp.scentProfileId))
                  : [],
              };
            })
          );
        }
      })
      .catch(() => null);

    // Refresh profile counts
    fetch("/api/v1/scent-profiles")
      .then((r) => (r.ok ? r.json() : null))
      .then((scentRes) => {
        if (scentRes?.data && Array.isArray(scentRes.data)) {
          setScentProfiles(scentRes.data);
        }
      })
      .catch(() => null);
  };

  const handleSaveScentProfile = async (profileData: Partial<ScentProfile>) => {
    const token = authSession?.token;
    const isEdit = Boolean(profileData.id);
    const url = isEdit
      ? `/api/v1/admin/scent-profiles/${profileData.id}`
      : "/api/v1/admin/scent-profiles";
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(profileData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.error?.message || err?.message || "Failed to save scent profile");
    }
    const saved = await res.json();
    const profile = saved.data || saved;
    setScentProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      const next = exists
        ? prev.map((p) => (p.id === profile.id ? { ...p, ...profile } : p))
        : [...prev, profile];
      return [...next].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    });
    addToast("system", isEdit ? "Profile Updated" : "Profile Created", `"${profile.nameEn}" scent profile is saved.`);
  };

  const handleToggleScentProfileVisibility = async (profile: ScentProfile) => {
    try {
      await handleSaveScentProfile({
        id: profile.id,
        isFeatured: !profile.isFeatured,
      });
    } catch (err: any) {
      addToast("system", "Update Failed", err?.message || "Could not update visibility.");
    }
  };

  const handleMoveScentProfile = async (profileId: string, direction: "up" | "down") => {
    const ordered = [...scentProfiles].sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const idx = ordered.findIndex((p) => p.id === profileId);
    const targetIdx = direction === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ordered.length) return;

    const current = ordered[idx]!;
    const target = ordered[targetIdx]!;
    const swapped = [...ordered];
    swapped[idx] = target;
    swapped[targetIdx] = current;

    // Normalize sequential sortOrder for the two swapped items (or all if colliding)
    const needsFullNormalize = (current.sortOrder || 0) === (target.sortOrder || 0);
    const updates = needsFullNormalize
      ? swapped.map((p, i) => ({ id: p.id, sortOrder: i }))
      : [
          { id: current.id, sortOrder: target.sortOrder ?? targetIdx },
          { id: target.id, sortOrder: current.sortOrder ?? idx },
        ];

    const token = authSession?.token;
    const prevProfiles = scentProfiles;
    setScentProfiles(
      swapped.map((p, i) => ({
        ...p,
        sortOrder: needsFullNormalize ? i : (updates.find((u) => u.id === p.id)?.sortOrder ?? p.sortOrder ?? i),
      })),
    );

    try {
      await Promise.all(
        updates.map((u) =>
          fetch(`/api/v1/admin/scent-profiles/${u.id}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({ sortOrder: u.sortOrder }),
          }).then((res) => {
            if (!res.ok) throw new Error("Failed to save scent profile order");
          }),
        ),
      );
      addToast("system", "Order Updated", `Updated display order for "${current.nameEn}".`);
    } catch (err: any) {
      setScentProfiles(prevProfiles);
      addToast("system", "Reorder Failed", err?.message || "Could not reorder scent profiles.");
    }
  };

  const promptDeleteScentProfile = (profileId: string, profileName: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Scent Profile",
      itemId: profileId,
      itemName: profileName,
      warning: `This will remove the "${profileName}" scent profile and detach it from all products.`,
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/scent-profiles/${profileId}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Failed to delete scent profile");
          }
          setScentProfiles((prev) => prev.filter((p) => p.id !== profileId));
          addToast("system", "Profile Deleted", `Scent profile "${profileName}" has been removed.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("Failed to delete scent profile:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete scent profile.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleSaveScentFamily = async (familyData: Partial<AdminScentFamily>) => {
    const token = authSession?.token;
    const isEdit = Boolean(familyData.id);
    const url = isEdit
      ? `/api/v1/admin/scent-families/${encodeURIComponent(familyData.id!)}`
      : "/api/v1/admin/scent-families";
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(familyData),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.error?.message || err?.message || "Failed to save scent family");
    }
    const saved = await res.json();
    const family: AdminScentFamily = saved.data || saved;
    setScentFamilies((prev) => {
      const exists = prev.some((f) => f.id === family.id);
      const next = exists
        ? prev.map((f) => (f.id === family.id ? { ...f, ...family } : f))
        : [...prev, family];
      return [...next].sort((a, b) => a.nameEn.localeCompare(b.nameEn));
    });
    addToast("system", isEdit ? "Family Updated" : "Family Created", `"${family.nameEn}" scent family saved.`);
  };

  const promptDeleteScentFamily = (familyId: string, familyName: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Scent Family",
      itemId: familyId,
      itemName: familyName,
      warning: `This will remove "${familyName}" and clear the scent family link from any assigned products.`,
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/scent-families/${encodeURIComponent(familyId)}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Failed to delete scent family");
          }
          setScentFamilies((prev) => prev.filter((f) => f.id !== familyId));
          addToast("system", "Family Deleted", `Scent family "${familyName}" has been removed.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("Failed to delete scent family:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete scent family.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleInlineCreateTag = async (nameEn: string): Promise<TagItem | null> => {
    try {
      const token = authSession?.token;
      const res = await fetch("/api/v1/admin/tags", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nameEn: nameEn.trim(),
          nameAr: nameEn.trim(),
          slug: slugify(nameEn),
          colorHex: "#D4AF37",
          isFeatured: true,
        }),
      });

      if (res.ok) {
        const json = await res.json();
        const created: TagItem = json.data;
        setTags((prev) => [created, ...prev]);
        addAuditLog("TAG_CREATED", `Inline tag created: ${created.nameEn}`);
        addToast("system", "Tag Created", `Tag "${created.nameEn}" created and selected.`);
        return created;
      }
    } catch (err) {
      console.warn("Failed inline tag creation:", err);
    }
    const fallback: TagItem = {
      id: `tag-${Date.now()}`,
      nameEn: nameEn.trim(),
      nameAr: nameEn.trim(),
      slug: slugify(nameEn),
      colorHex: "#D4AF37",
      isFeatured: true,
      productCount: 0,
    };
    setTags((prev) => [fallback, ...prev]);
    return fallback;
  };

  // Collection Actions
  const handleSaveCollection = async (collectionData: Partial<CollectionItem>) => {
    try {
      const token = authSession?.token;
      const res = await fetch("/api/v1/admin/collections", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(collectionData),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || errJson?.message || `Failed to save collection (status ${res.status})`);
      }

      const json = await res.json();
      const saved = json.data;
      if (saved) {
        const orderedProducts = (collectionData.productIds || []).map((pId) => {
          const savedProd = Array.isArray(saved.products)
            ? saved.products.find((sp: any) => sp.id === pId || sp.slug === pId)
            : undefined;
          const prod = products.find((p) => p.id === pId || p.slug === pId);
          return {
            id: pId,
            slug: savedProd?.slug || prod?.slug || pId,
            nameEn: savedProd?.nameEn || prod?.name || pId,
            nameAr: savedProd?.nameAr || prod?.nameAr,
            brand: savedProd?.brand || prod?.brand || "",
            price: savedProd?.price ?? prod?.price ?? 0,
            image: savedProd?.image || prod?.imageUrl || prod?.images?.[0] || "/product-placeholder.svg",
            concentration: savedProd?.concentration || prod?.concentration,
            isPublished: savedProd?.isPublished ?? (prod ? prod.status === "PUBLISHED" : true),
          };
        });

        const fullItem: CollectionItem = {
          id: saved.id,
          nameEn: saved.nameEn,
          nameAr: saved.nameAr,
          slug: saved.slug,
          descriptionEn: saved.descriptionEn || "",
          descriptionAr: saved.descriptionAr || "",
          heroImageUrl: saved.heroImageUrl || "",
          isFeatured: Boolean(saved.isFeatured),
          productIds: collectionData.productIds || [],
          productCount: (collectionData.productIds || []).length,
          products: orderedProducts,
          createdAt: saved.createdAt,
          updatedAt: saved.updatedAt,
        };

        setCollections((prev) => {
          const idx = prev.findIndex((c) => c.id === saved.id || (collectionData.id && (c.id === collectionData.id || c.slug === collectionData.slug)));
          if (idx >= 0) {
            const next = [...prev];
            next[idx] = fullItem;
            return next;
          }
          return [fullItem, ...prev];
        });
        setShowCollectionModal(false);
        setCollectionToEdit(null);
        addAuditLog("COLLECTION_SAVED", `Collection "${saved.nameEn}" [${saved.isFeatured ? "Featured" : "Standard"}]`);
        addToast("system", "Collection Saved", `Collection "${saved.nameEn}" saved to database.`);
        return;
      }
    } catch (err: any) {
      console.error("DB collection save failed:", err);
      addToast("cancel", "Collection Save Error", err?.message || "Failed to save collection.");
      throw err;
    }
  };

  const promptDeleteCollection = (id: string, name: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Collection",
      itemId: id,
      itemName: name,
      warning: "All fragrance links to this collection will be severed. The associated products will remain safe in your catalog.",
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/collections/${id}`, {
            method: "DELETE",
            headers: {
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Failed to delete collection from server");
          }
          setCollections((prev) => prev.filter((c) => c.id !== id && c.slug !== id));
          addAuditLog("COLLECTION_DELETED", `Collection ${id} (${name})`);
          addToast("system", "Collection Deleted", `"${name}" removed from database.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("DB collection delete failed:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete collection from database. Record preserved.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleDeleteCollection = async (id: string, name: string) => {
    promptDeleteCollection(id, name);
  };

  const handleToggleFeaturedCollection = async (collection: CollectionItem) => {
    try {
      const token = authSession?.token;
      const response = await fetch(`/api/v1/admin/collections/${collection.id}/toggle`, {
        method: "POST",
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error?.message || "Unable to update collection visibility.");
      }

      const nextFeatured = Boolean(payload.data?.isFeatured);
      setCollections((prev) =>
        prev.map((c) => (c.id === collection.id ? { ...c, isFeatured: nextFeatured } : c))
      );
      addAuditLog("COLLECTION_FEATURED_TOGGLED", `Collection "${collection.nameEn}" featured: ${nextFeatured}`);
      return;
    } catch (err) {
      console.warn("DB collection toggle failed:", err);
      addToast("cancel", "Collection Visibility Error", err instanceof Error ? err.message : "Unable to update collection visibility.");
    }
  };

  // Brand Actions
  const handleSaveBrand = async (brand: BrandItem) => {
    try {
      const token = authSession?.token;
      const res = await fetch("/api/v1/admin/brands", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(brand),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || errJson?.message || "Failed to persist Maison to database");
      }
      const json = await res.json();
      const savedBrand = { ...brand, ...json.data, metaTitle: json.data?.metaTitleEn ?? brand.metaTitle, metaDescription: json.data?.metaDescriptionEn ?? brand.metaDescription };
      setBrands((prev) => {
        const idx = prev.findIndex((b) => b.id === savedBrand.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = savedBrand;
          return next;
        }
        return [savedBrand, ...prev];
      });
      addAuditLog("BRAND_SAVED", `Maison ${savedBrand.name} [SEO: /brands/${savedBrand.slug}]`);
      addToast("system", "Maison Saved", `Brand "${savedBrand.name}" successfully saved to database.`);
    } catch (err: any) {
      console.error("DB brand creation failed:", err);
      addToast("cancel", "Maison Save Error", err?.message || "Could not save brand to database.");
      throw err;
    }
  };

  const promptDeleteBrand = (id: string, name: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Maison",
      itemId: id,
      itemName: name,
      warning: "Any products currently associated with this Maison will have their brand relation cleared.",
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/brands/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Failed to delete brand from server");
          }
          setBrands((prev) => prev.filter((b) => b.id !== id));
          addAuditLog("BRAND_DELETED", `Maison ${id} (${name})`);
          addToast("system", "Maison Deleted", `Brand "${name}" removed from database.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("Failed to delete brand:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete brand from database. Record preserved.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleDeleteBrand = (id: string, name: string) => {
    promptDeleteBrand(id, name);
  };

  // Note Actions
  const handleSaveNoteModal = async (note: NoteItem) => {
    try {
      const token = authSession?.token;
      const res = await fetch("/api/v1/admin/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          id: note.id,
          name: note.nameEn,
          nameAr: note.nameAr,
          categoryEn: note.family || "General",
          categoryAr: "عام",
          descriptionEn: note.descriptionEn,
          descriptionAr: note.descriptionAr,
          heroImageUrl: note.heroImageUrl,
          slug: note.slug,
          metaTitleEn: note.metaTitle,
          metaDescriptionEn: note.metaDescription,
        }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error?.message || errJson?.message || "Failed to persist note to database");
      }
      const json = await res.json();
      const savedNote = { ...note, ...json.data, slug: json.data?.slugEn || note.slug, metaTitle: json.data?.metaTitleEn ?? note.metaTitle, metaDescription: json.data?.metaDescriptionEn ?? note.metaDescription };
      setNotes((prev) => {
        const idx = prev.findIndex((n) => n.id === savedNote.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = savedNote;
          return next;
        }
        return [savedNote, ...prev];
      });
      addAuditLog("NOTE_SAVED", `Note ${savedNote.nameEn || note.nameEn} [SEO: /notes/${savedNote.slug || note.slug}]`);
      addToast("system", "Note Saved", `Scent note "${note.nameEn}" successfully saved to database.`);
    } catch (err: any) {
      console.error("DB note creation failed:", err);
      addToast("cancel", "Note Save Error", err?.message || "Could not save note to database.");
      throw err;
    }
  };

  const promptDeleteNote = (id: string, name: string) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Scent Note",
      itemId: id,
      itemName: name,
      warning: "This scent note will be removed from all fragrance olfactory pyramids in the database.",
      isDeleting: false,
      onConfirm: async () => {
        setDeleteConfirm((prev) => ({ ...prev, isDeleting: true }));
        try {
          const token = authSession?.token;
          const res = await fetch(`/api/v1/admin/notes/${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          if (!res.ok) {
            const errData = await res.json().catch(() => null);
            throw new Error(errData?.error?.message || errData?.message || "Failed to delete note from server");
          }
          setNotes((prev) => prev.filter((n) => n.id !== id));
          addAuditLog("NOTE_DELETED", `Note ${id} (${name})`);
          addToast("system", "Note Deleted", `Scent note "${name}" removed from database.`);
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        } catch (err: any) {
          console.error("Failed to delete note:", err);
          addToast("cancel", "Deletion Failed", err?.message || "Could not delete note from database. Record preserved.");
          setDeleteConfirm((prev) => ({ ...prev, isDeleting: false }));
        }
      },
    });
  };

  const handleDeleteNote = (id: string, name: string) => {
    promptDeleteNote(id, name);
  };

  // Bulk CSV Import Action
  const handleBulkCsvImportSuccess = async (
    newProducts: ProductItem[],
    newBrands: BrandItem[],
    newNotes: NoteItem[]
  ) => {
    if (!authSession?.token) {
      throw new Error("Your administrator session has expired. Sign in and retry the import.");
    }

    // One spreadsheet row represents one volume. Group rows by product before
    // saving so repeated product rows become variants instead of replacements.
    const groupedProducts = new Map<string, ProductItem>();
    for (const product of newProducts) {
      const key = product.slug || `${product.brand}-${product.name}`.toLowerCase();
      const current = groupedProducts.get(key);
      const variants = [...(current?.variants || []), ...(product.variants || [])];
      const variantsBySku = new Map(
        variants.map((variant) => [String(variant.sku || "").trim().toLowerCase(), variant]),
      );
      groupedProducts.set(key, {
        ...(current || product),
        ...product,
        name: product.name || current?.name || "",
        nameAr: product.nameAr || current?.nameAr || product.name || "",
        scentFamily: product.scentFamily || current?.scentFamily,
        scentProfileNames:
          product.scentProfileNames && product.scentProfileNames.length > 0
            ? product.scentProfileNames
            : current?.scentProfileNames,
        tagNames:
          product.tagNames && product.tagNames.length > 0
            ? product.tagNames
            : current?.tagNames,
        topNotes:
          product.topNotes && product.topNotes.length > 0 ? product.topNotes : current?.topNotes,
        heartNotes:
          product.heartNotes && product.heartNotes.length > 0 ? product.heartNotes : current?.heartNotes,
        baseNotes:
          product.baseNotes && product.baseNotes.length > 0 ? product.baseNotes : current?.baseNotes,
        descriptionEn: product.descriptionEn || current?.descriptionEn,
        descriptionAr: product.descriptionAr || current?.descriptionAr,
        perfumer: product.perfumer || current?.perfumer,
        perfumerBio: product.perfumerBio || current?.perfumerBio,
        longevity: product.longevity || current?.longevity,
        sillage: product.sillage || current?.sillage,
        countryOfOrigin: product.countryOfOrigin || current?.countryOfOrigin,
        releaseYear: product.releaseYear || current?.releaseYear,
        metaTitle: product.metaTitle || current?.metaTitle,
        metaDescription: product.metaDescription || current?.metaDescription,
        images:
          product.images && product.images.length > 0 ? product.images : current?.images,
        imageUrl: product.imageUrl || current?.imageUrl,
        isFeatured: Boolean(product.isFeatured || current?.isFeatured),
        variants: [...variantsBySku.values()],
      });
    }

    const savedProducts: ProductItem[] = [];
    for (const product of groupedProducts.values()) {
      const response = await fetch("/api/v1/admin/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authSession.token}`,
        },
        body: JSON.stringify({
          ...product,
          name: product.name,
          nameEn: product.name,
          variantSyncMode: "merge",
          tags: product.tagNames && product.tagNames.length > 0 ? product.tagNames : product.tags,
          scentProfiles:
            product.scentProfileNames && product.scentProfileNames.length > 0
              ? product.scentProfileNames
              : product.scentProfiles,
          ...(product.metaTitle?.trim() ? { metaTitleEn: product.metaTitle.trim() } : {}),
          ...(product.metaDescription?.trim() ? { metaDescriptionEn: product.metaDescription.trim() } : {}),
          images: product.images || (product.imageUrl ? [product.imageUrl] : []),
          variants: product.variants || [],
        }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.success) {
        throw new Error(result?.error?.message || result?.message || `Could not save ${product.name}.`);
      }

      const saved = result.data;
      const savedVariants: ProductVariantItem[] = Array.isArray(saved?.variants)
        ? saved.variants.map((variant: any) => {
          const regularPrice = variant.compareAtPrice
            ? Number(variant.compareAtPrice)
            : Number(variant.price) || 0;
          const sellingPrice = variant.discountPrice
            ? Number(variant.discountPrice)
            : Number(variant.price) || regularPrice;
          return {
            id: variant.id,
            sku: variant.sku,
            volume: variant.volume || `${variant.volumeMl || 100}ml`,
            volumeMl: variant.volumeMl || 100,
            regularPrice,
            originalPrice: regularPrice,
            basePrice: regularPrice,
            price: sellingPrice,
            discountPrice: sellingPrice < regularPrice ? sellingPrice : null,
            stock: variant.inventory?.sealedQuantity ?? 0,
            stockQuantity: variant.inventory?.sealedQuantity ?? 0,
            warehouse: variant.warehouse || "DXB-MAIN",
            isDefault: Boolean(variant.isDefault),
            isSampleVial: Boolean(variant.isSampleVial),
          };
        })
        : product.variants || [];
      const defaultVariant = savedVariants.find((variant) => variant.isDefault) || savedVariants[0];

      savedProducts.push({
        ...product,
        id: String(saved.id),
        slug: saved.slug || product.slug,
        name: saved.nameEn || product.name,
        nameAr: saved.nameAr || product.nameAr,
        brand: saved.brand?.name || product.brand,
        brandSlug: saved.brand?.slug || product.brandSlug,
        scentFamily: saved.scentFamily?.nameEn || product.scentFamily,
        descriptionEn: saved.descriptionEn || product.descriptionEn,
        descriptionAr: saved.descriptionAr || product.descriptionAr,
        metaTitle: saved.metaTitleEn ?? product.metaTitle,
        metaDescription: saved.metaDescriptionEn ?? product.metaDescription,
        images: Array.isArray(saved.images) ? saved.images : product.images,
        imageUrl: Array.isArray(saved.images) && saved.images[0] ? saved.images[0] : product.imageUrl,
        status: saved.isPublished ? "PUBLISHED" : "DRAFT",
        tags: Array.isArray(saved.tags) ? saved.tags.map((relation: any) => relation.tag || relation) : product.tags,
        tagIds: Array.isArray(saved.tags) ? saved.tags.map((relation: any) => (relation.tag || relation).id) : product.tagIds,
        scentProfiles: Array.isArray(saved.scentProfiles)
          ? saved.scentProfiles.map((relation: any) => relation.scentProfile || relation)
          : product.scentProfiles,
        scentProfileIds: Array.isArray(saved.scentProfiles)
          ? saved.scentProfiles.map((relation: any) => (relation.scentProfile || relation).id)
          : product.scentProfileIds,
        topNotes: Array.isArray(saved.notes)
          ? saved.notes.filter((n: any) => n.position === "TOP").map((n: any) => n.note?.nameEn || n.nameEn).filter(Boolean)
          : product.topNotes,
        heartNotes: Array.isArray(saved.notes)
          ? saved.notes.filter((n: any) => n.position === "HEART").map((n: any) => n.note?.nameEn || n.nameEn).filter(Boolean)
          : product.heartNotes,
        baseNotes: Array.isArray(saved.notes)
          ? saved.notes.filter((n: any) => n.position === "BASE").map((n: any) => n.note?.nameEn || n.nameEn).filter(Boolean)
          : product.baseNotes,
        perfumer: Array.isArray(saved.perfumers) && saved.perfumers.length > 0
          ? saved.perfumers.map((p: any) => p.perfumer?.name || p.name).filter(Boolean).join(", ")
          : product.perfumer,
        sku: String(defaultVariant?.sku || product.sku),
        price: `${Number(defaultVariant?.price || 0)} AED`,
        stock: Number(defaultVariant?.stockQuantity || 0),
        variants: savedVariants,
      });
    }

    setProducts((previous) => {
      const next = [...previous];
      for (const product of savedProducts) {
        const index = next.findIndex((item) => item.id === product.id || item.slug === product.slug);
        if (index >= 0) next[index] = product;
        else next.unshift(product);
      }
      return next;
    });
    void refreshDashboardMetrics();

    // Refresh live reference lists (tags, scent profiles, brands, notes) from DB
    const authHeaders = { Authorization: `Bearer ${authSession.token}` };
    await Promise.allSettled([
      fetch("/api/v1/admin/tags", { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (j?.data) setTags(j.data); }),
      fetch("/api/v1/admin/scent-profiles", { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (j?.data) setScentProfiles(j.data); }),
      fetch("/api/v1/brands")
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.data && Array.isArray(j.data)) {
            setBrands(j.data.filter((b: any) => !isMockItem(b)).map((b: any) => ({
              id: b.id,
              name: b.name,
              slug: b.slug,
              type: b.type,
              countryEn: b.countryOfOrigin || "France",
              countryAr: b.countryOfOrigin || "فرنسا",
              year: 1983,
              perfumer: "Master Perfumer",
              storyEn: b.descriptionEn || "",
              storyAr: b.descriptionAr || "",
              metaTitle: b.metaTitleEn || "",
              metaDescription: b.metaDescriptionEn || "",
              logoUrl: b.logoUrl || "",
              heroImageUrl: b.heroImageUrl || "",
              perfumesCount: b._count?.products || 1,
            })));
          }
        }),
      fetch("/api/v1/admin/scent-families", { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (j?.data) setScentFamilies(j.data); }),
      fetch("/api/v1/admin/notes", { headers: authHeaders })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (j?.data) setNotes(j.data); }),
    ]);

    addAuditLog(
      "BULK_CSV_SEO_IMPORT",
      `Imported ${savedProducts.length} products with ${newProducts.length} spreadsheet variant rows, created ${newBrands.length} brands, resolved ${newNotes.length} scent notes`
    );
  };

  const handleDownloadTemplateDirect = () => {
    downloadExcelTemplate("muschio_luxury_catalog_template.xlsx");
  };

  // Order Actions with Backend Synchronization & Email Trigger
  const updateOrderStatus = async (
    orderId: string,
    nextStatus: string,
    trackingNumber?: string,
    carrier?: string,
    reason?: string
  ) => {
    try {
      const token = authSession?.token;
      const targetOrder = orders.find((o) => o.id === orderId || o.number === orderId);
      const res = await fetch("/api/v1/admin/orders/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          orderId,
          orderNumber: targetOrder?.orderNumber || targetOrder?.number || targetOrder?.id,
          status: nextStatus,
          trackingNumber,
          carrier,
          reason: reason || (nextStatus === "CANCELLED" ? "Admin cancelled via control panel" : undefined),
        }),
      });
      const payload = await res.json().catch(() => null);
      if (res.ok && payload?.success && payload?.data?.order?.status) {
        const confirmedOrder = payload.data.order;
        setOrders((prev) => prev.map((o) =>
          o.id === orderId || o.number === orderId
            ? { ...o, status: confirmedOrder.status, fulfillments: confirmedOrder.fulfillments, payments: confirmedOrder.payments }
            : o
        ));
        setSelectedOrderForDetail((prev: any) =>
          prev && (prev.id === orderId || prev.number === orderId)
            ? { ...prev, ...confirmedOrder }
            : prev
        );
        addAuditLog("ORDER_STATUS_UPDATE", `${orderId} -> ${confirmedOrder.status}`);
        void refreshDashboardMetrics();
        const displayOrderRef = targetOrder?.orderNumber || targetOrder?.number || orderId;
        if (confirmedOrder.status === "CANCELLED") {
          playLuxuryChime("cancel");
          addToast("cancel", "Order Cancelled", `Order ${displayOrderRef} status set to CANCELLED.`);
        } else {
          addToast("order", "Status Updated", `Order ${displayOrderRef} set to ${confirmedOrder.status}`);
        }
        return confirmedOrder;
      } else {
        throw new Error(payload?.error?.message || "The order status could not be updated.");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "The order status could not be updated.";
      addToast("cancel", "Status Update Failed", message);
      throw err;
    }
  };

  // Dispatch / Resend Order Notifications (WhatsApp & Email)
  const handleResendNotification = async (orderId: string, channel: "whatsapp" | "email") => {
    try {
      const token = authSession?.token;
      const res = await fetch("/api/v1/admin/orders/notify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ orderId, channels: [channel] }),
      });
      if (res.ok) {
        addToast(
          "order",
          `${channel === "whatsapp" ? "WhatsApp" : "Email"} Sent`,
          `Order confirmation re-dispatched to client via ${channel.toUpperCase()}`
        );
      }
    } catch {
      addToast("cancel", "Dispatch Error", "Failed to contact dispatch server");
    }
  };

  // Enquiry Workflow Actions
  const updateEnquiryStatus = async (enquiryId: string, nextStatus: "NEW" | "IN_PROGRESS" | "RESOLVED" | "ARCHIVED") => {
    setEnquiries((prev) =>
      prev.map((e) =>
        (e.enquiryId === enquiryId || e.id === enquiryId || e.aggregateId === enquiryId)
          ? { ...e, status: nextStatus }
          : e
      )
    );
    addAuditLog("ENQUIRY_STATUS_UPDATE", `${enquiryId} -> ${nextStatus}`);

    try {
      const token = authSession?.token;
      await fetch("/api/v1/admin/enquiries/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ enquiryId, status: nextStatus }),
      });
      addToast("enquiry", "Enquiry Updated", `Status marked as ${nextStatus}`);
    } catch (err) {
      console.warn("Could not update enquiry status on server:", err);
    }
  };

  // Review Actions
  const handleReviewAction = async (reviewId: string, status: string) => {
    setReviews((prev) =>
      prev.map((r) => (r.id === reviewId ? { ...r, status } : r))
    );
    addAuditLog("REVIEW_MODERATED", `${reviewId} status=${status}`);
    try {
      const token = authSession?.token;
      await fetch("/api/v1/admin/reviews/status", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ reviewId, status }),
      });
      addToast("review", "Review Moderated", `Status updated to ${status}`);
    } catch (err) {
      console.warn("Could not update review status on server:", err);
    }
  };

  const promptDeleteReview = (review: any) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Review",
      itemId: review.id,
      itemName: `Review by ${review.customer || "Client"} ("${review.title || review.product || "Review"}")`,
      warning: "This client review will be permanently deleted from the database.",
      isDeleting: false,
      onConfirm: async () => {
        try {
          const token = authSession?.token;
          await fetch(`/api/v1/admin/reviews/${review.id}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          setReviews((prev) => prev.filter((r) => r.id !== review.id));
          addAuditLog("REVIEW_DELETED", `Deleted review ${review.id}`);
          addToast("system", "Review Deleted", "Client review permanently removed");
        } catch (err: any) {
          console.error("Failed to delete review:", err);
          addToast("cancel", "Delete Failed", err.message || "Failed to remove review");
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        }
      },
    });
  };

  const promptDeleteEnquiry = (enquiry: EnquiryItem) => {
    setDeleteConfirm({
      isOpen: true,
      itemType: "Enquiry",
      itemId: enquiry.id,
      itemName: `Message from ${enquiry.name} (${enquiry.enquiryId || enquiry.id})`,
      warning: "This contact message/enquiry will be permanently deleted from the database.",
      isDeleting: false,
      onConfirm: async () => {
        try {
          const token = authSession?.token;
          await fetch(`/api/v1/admin/enquiries/${enquiry.id}`, {
            method: "DELETE",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          });
          setEnquiries((prev) => prev.filter((e) => e.id !== enquiry.id));
          addAuditLog("ENQUIRY_DELETED", `Deleted enquiry ${enquiry.id}`);
          addToast("system", "Message Deleted", "Enquiry record permanently removed");
        } catch (err: any) {
          console.error("Failed to delete enquiry:", err);
          addToast("cancel", "Delete Failed", err.message || "Failed to remove enquiry");
        } finally {
          setDeleteConfirm((prev) => ({ ...prev, isOpen: false, isDeleting: false }));
        }
      },
    });
  };

  // Settings Save
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    setSettingsFeedback("Saving configuration to the database...");
    try {
      const token = authSession?.token;
      const res = await fetch("/api/v1/admin/settings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(storeSettings),
      });
      if (res.ok) {
        addAuditLog("STORE_SETTINGS_SAVED", "Social handles and Concierge info persisted to DB");
        setSettingsFeedback("Settings and Social Links saved successfully to PostgreSQL! Sync active.");
        addToast("system", "Store Settings Saved", "All store configuration active on storefront");
      } else {
        const errJson = await res.json().catch(() => null);
        const errMsg = errJson?.error?.message || errJson?.message || "Server returned an error";
        setSettingsFeedback(`Error: ${errMsg}`);
        addToast("cancel", "Settings Save Failed", errMsg);
      }
    } catch (err: any) {
      console.warn("Could not persist settings to server:", err);
      setSettingsFeedback("Network issue: could not reach server.");
      addToast("cancel", "Network Error", "Could not reach database server to persist settings.");
    } finally {
      setIsSavingSettings(false);
      setTimeout(() => setSettingsFeedback(""), 4500);
    }
  };

  // Dynamic Dashboard Metrics
  const totalStockUnits = useMemo(() => products.reduce((acc, p) => acc + (p.stock || 0), 0), [products]);
  const totalTesterUnits = useMemo(() => products.reduce((acc, p) => acc + (p.testerStock || 0), 0), [products]);
  const pendingReviewsCount = useMemo(() => reviews.filter((r) => r.status === "PENDING").length, [reviews]);
  const totalRevenueFromOrders = useMemo(() => {
    return orders
      .filter((o) => o.status === "PAID" || o.status === "FULFILLING" || o.status === "SHIPPED" || o.status === "DELIVERED")
      .reduce((sum, o) => {
        const amt = typeof o.amount === "string" ? parseFloat(o.amount.replace(/[^0-9.]/g, "")) : Number(o.totalAmount || 0);
        return sum + (isNaN(amt) ? 0 : amt);
      }, 0);
  }, [orders]);

  if (!authSession) {
    return <AdminLoginGate onLoginSuccess={(session) => setAuthSession(session)} />;
  }

  return (
    <div
      className={`min-h-screen md:h-screen md:overflow-hidden ${adminTheme === "dark" ? "dark bg-[#0D0F0D] text-neutral-100" : "bg-[#F8F9FA] text-neutral-900"
        } flex flex-col md:flex-row font-sans antialiased selection:bg-black selection:text-white dark:selection:bg-white dark:selection:text-black`}
    >
      {/* MOBILE TOP NAVIGATION BAR (< md) */}
      <header className="md:hidden sticky top-0 z-40 flex items-center justify-between px-3 sm:px-4 py-2.5 bg-white dark:bg-black border-b border-neutral-200 dark:border-neutral-800 shadow-sm">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsMobileNavOpen(true)}
            className="p-1.5 -ms-1 text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
            aria-label="Open Navigation Menu"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-1.5">
            <img src="/brand/muschio-wordmark.png" alt="Muschio" className="h-6 w-24 object-cover brightness-0 dark:invert" />
            <span className="text-xs font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-black text-white dark:bg-white dark:text-black font-mono">
              Admin
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Live Sync Status Toggle */}
          <button
            type="button"
            onClick={() => setIsLiveActive(!isLiveActive)}
            title={isLiveActive ? "Real-time sync active (Tap to pause)" : "Sync paused (Tap to resume)"}
            className="p-2 rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
          >
            <span className="relative flex h-2 w-2">
              {isLiveActive && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              )}
              <span className={`relative inline-flex rounded-full h-2 w-2 ${isLiveActive ? "bg-emerald-500" : "bg-neutral-400"}`}></span>
            </span>
          </button>

          {/* Audio Chime */}
          <button
            type="button"
            onClick={() => setIsAudioEnabled(!isAudioEnabled)}
            title={isAudioEnabled ? "Audio chimes active" : "Audio muted"}
            className="p-1.5 rounded-md border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
          >
            {isAudioEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setAdminTheme(adminTheme === "light" ? "dark" : "light")}
            className="px-2.5 py-1 text-xs font-semibold rounded border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 font-mono hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
            title="Toggle Light / Dark"
          >
            {adminTheme === "light" ? "DARK" : "LIGHT"}
          </button>

          {/* Storefront Link */}
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
            title="Open Live Storefront"
          >
            <ExternalLink size={15} />
          </a>
        </div>
      </header>

      {/* MOBILE BACKDROP OVERLAY */}
      {isMobileNavOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setIsMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* SIDEBAR NAVIGATION (Drawer on Mobile, Sticky Pinned on Desktop) */}
      <aside
        className={`fixed inset-y-0 start-0 z-50 ${isSidebarCollapsed ? "md:w-20" : "md:w-64"
          } w-72 max-w-[85vw] h-[100dvh] max-h-[100dvh] md:h-screen md:max-h-screen md:sticky md:top-0 md:self-start bg-white dark:bg-black border-e border-neutral-200 dark:border-neutral-800 flex flex-col shrink-0 overflow-hidden transform transition-all duration-300 ease-in-out md:translate-x-0 ${isMobileNavOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full md:translate-x-0"
          }`}
      >
        {/* 1. Header (Brand Logo & Collapse/Close Controls) - Fixed at top, never scrolls */}
        <div className={`shrink-0 border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black ${isSidebarCollapsed ? "p-3" : "px-4 py-3.5"}`}>
          <div className={`flex items-center ${isSidebarCollapsed ? "justify-center" : "justify-between"}`}>
            <div className="flex items-center gap-3 overflow-hidden">
              {isSidebarCollapsed && !isMobileNavOpen && (
                <img src="/brand/muschio-wordmark.png" alt="Muschio" className="w-8 h-6 object-cover brightness-0 dark:invert shrink-0" />
              )}
              {(!isSidebarCollapsed || isMobileNavOpen) && (
                <div className="transition-opacity duration-200 overflow-hidden">
                  <img src="/brand/muschio-wordmark.png" alt="Muschio" className="h-6 w-24 object-cover brightness-0 dark:invert" />
                  <span className="text-xs uppercase tracking-[0.15em] text-neutral-600 dark:text-neutral-400 font-semibold block font-mono whitespace-nowrap">Admin Panel</span>
                </div>
              )}
            </div>

            {/* Mobile Close Button */}
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(false)}
              className="md:hidden p-1.5 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
              aria-label="Close Navigation"
            >
              <X size={18} />
            </button>

            {/* Desktop Collapse Toggle in Sidebar */}
            {!isSidebarCollapsed && (
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(true)}
                className="hidden md:flex p-1.5 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0"
                title="Collapse Sidebar (Ctrl+B)"
                aria-label="Collapse Sidebar"
              >
                <PanelLeftClose size={18} />
              </button>
            )}
          </div>

          {/* Desktop Expand Icon Button when collapsed */}
          {isSidebarCollapsed && (
            <div className="hidden md:flex justify-center mt-2 pt-2 border-t border-neutral-100 dark:border-neutral-900">
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                className="p-1 text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                title="Expand Sidebar (Ctrl+B)"
                aria-label="Expand Sidebar"
              >
                <PanelLeft size={16} />
              </button>
            </div>
          )}
        </div>

        {/* 2. Scrollable Navigation List - Fully Isolated Container */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden custom-scrollbar overscroll-contain px-2.5 py-2">
          <nav className="space-y-1 text-xs font-sans pb-6">
            {([
              {
                title: "Overview",
                items: [
                  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
                ],
              },
              {
                title: "Operations",
                items: [
                  { id: "orders", label: "Orders", icon: ShoppingBag, count: dashboardMetrics?.totalOrders },
                  { id: "customers", label: "Customers", icon: Users },
                  { id: "returns", label: "Returns", icon: RotateCcw, count: returns.length },
                  { id: "support", label: "Support Chat", icon: MessageCircle, count: supportUnreadCount > 0 ? supportUnreadCount : undefined },
                  { id: "enquiries", label: "Messages & Inquiries", icon: MessageSquare, count: enquiries.filter(e => e.status === "NEW").length || undefined },
                  { id: "notifications", label: "Email Delivery", icon: Mail },
                ],
              },
              {
                title: "Catalog",
                items: [
                  { id: "products", label: "Products", icon: Package, count: dashboardMetrics?.allProducts },
                  { id: "inventory", label: "Inventory", icon: Warehouse },
                  { id: "brands", label: "Brands", icon: Award, count: brands.length },
                  { id: "notes", label: "Notes", icon: Layers, count: notes.length },
                  { id: "collections", label: "Collections", icon: Sparkles, count: collections.length },
                  { id: "homepage-collections", label: "Homepage Collections", icon: LayoutList },
                  { id: "tags", label: "Tags", icon: Tag, count: tags.length },
                  { id: "scent-profiles", label: "Scent Profiles", icon: Compass, count: scentProfiles.length },
                  { id: "scent-families", label: "Scent Families", icon: Layers, count: scentFamilies.length },
                  { id: "media", label: "Media Library", icon: ImageIcon },
                  { id: "purchasing", label: "Purchasing", icon: FileText },
                ],
              },
              {
                title: "Marketing & Growth",
                items: [
                  { id: "banners", label: "Banners", icon: ImageIcon, count: banners.length },
                  { id: "marketing", label: "Promotions & Rewards", icon: Gift },
                  { id: "reviews", label: "Reviews", icon: Star, count: pendingReviewsCount > 0 ? pendingReviewsCount : undefined },
                  { id: "markets", label: "Markets", icon: Globe },
                ],
              },
              {
                title: "System",
                items: [
                  { id: "settings", label: "Settings", icon: Share2 },
                  { id: "audit", label: "Audit Log", icon: ShieldCheck },
                ],
              },
            ] as Array<{
              title: string;
              items: Array<{ id: string; label: string; icon: any; count?: number }>;
            }>).map((group, groupIdx) => {
              const visibleItems = group.items.filter(
                (item) =>
                  item.id !== "customers" ||
                  authSession?.user.role === "SUPER_ADMIN" ||
                  authSession?.user.role === "ORDER_MANAGER",
              );
              if (visibleItems.length === 0) return null;
              const showText = !isSidebarCollapsed || isMobileNavOpen;
              return (
                <div key={group.title} className={groupIdx > 0 ? (showText ? "pt-2.5" : "pt-2 mt-2 border-t border-neutral-200 dark:border-neutral-800") : ""}>
                  {showText && (
                    <div className="px-3 pb-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                      {group.title}
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const isActive = activeTab === item.id;
                      const isServerTotal = item.id === "orders" || item.id === "products";
                      const showCount = item.count !== undefined && (item.count > 0 || isServerTotal);
                      return (
                        <button
                          key={item.id}
                          onClick={() => {
                            setActiveTab(item.id as AdminTab);
                            setIsMobileNavOpen(false);
                          }}
                          title={`${item.label}${item.count !== undefined ? ` (${item.count}${isServerTotal ? " total" : ""})` : ""}${isServerTotal && countsStatus === "stale" ? " — count may be out of date" : ""}`}
                          className={`w-full shrink-0 flex items-center ${showText ? "justify-between px-3 py-2" : "justify-center px-2 py-2"
                            } rounded-lg text-xs font-medium transition-all ${isActive
                              ? "bg-black text-white dark:bg-white dark:text-black shadow-sm"
                              : "text-neutral-700 hover:text-black dark:text-neutral-300 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900"
                            }`}
                        >
                          <span className={`flex items-center min-w-0 ${showText ? "gap-2.5" : "justify-center"}`}>
                            <div className="relative flex items-center justify-center shrink-0">
                              <Icon size={16} />
                              {!showText && showCount && (
                                <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 text-xs rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center font-mono font-bold ring-2 ring-white dark:ring-black leading-none">
                                  {(item.count ?? 0) > 99 ? "99+" : item.count}
                                </span>
                              )}
                            </div>
                            {showText && <span className="truncate">{item.label}</span>}
                          </span>
                          {showText && showCount && (
                            <span
                              className={`text-xs px-2 py-0.5 rounded font-mono font-medium shrink-0 ${isActive
                                ? "bg-neutral-800 text-white dark:bg-neutral-200 dark:text-black"
                                : "bg-neutral-100 text-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700"
                                }`}
                            >
                              {item.count}
                            </span>
                          )}
                          {showText && isServerTotal && item.count === undefined && <span className="text-xs text-neutral-400" aria-label="Count unavailable">—</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
          {!isSidebarCollapsed || isMobileNavOpen ? (
            <div className="px-3 pt-2 text-xs text-neutral-600 dark:text-neutral-400 font-medium" role="status">
              {countsStatus === "loading" ? "Loading order and product totals…" : countsStatus === "fresh" && countsUpdatedAt ? `Totals updated ${new Date(countsUpdatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : countsStatus === "stale" ? "Totals may be out of date" : "Totals unavailable"}
              {(countsStatus === "stale" || countsStatus === "error") && <button type="button" onClick={() => void refreshDashboardMetrics()} className="ml-2 underline underline-offset-2">Retry</button>}
            </div>
          ) : null}
        </div>

        {/* 3. User Session Footer - Compact, Solid & Never Colliding */}
        <div className={`shrink-0 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black shadow-[0_-4px_12px_rgba(0,0,0,0.02)] dark:shadow-[0_-4px_12px_rgba(0,0,0,0.3)] relative z-20 ${isSidebarCollapsed && !isMobileNavOpen ? "p-2" : "p-2.5"}`}>
          {isSidebarCollapsed && !isMobileNavOpen ? (
            <div className="flex flex-col items-center gap-2">
              <div className="relative">
                <div
                  className="w-8 h-8 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center font-bold text-xs shrink-0 cursor-default ring-1 ring-neutral-300 dark:ring-neutral-700"
                  title={`${authSession.user.name} (${authSession.user.role})`}
                >
                  {authSession.user.name.charAt(0) || "A"}
                </div>
                <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black" />
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  handleLogout();
                }}
                className="p-1.5 rounded-lg bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                title="Sign Out Session"
                aria-label="Sign Out Session"
              >
                <LogOut size={13} />
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900/60 p-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  <div className="w-8 h-8 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center font-bold text-xs ring-1 ring-neutral-300 dark:ring-neutral-700">
                    {authSession.user.name.charAt(0) || "A"}
                  </div>
                  <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-black" title="Active Administrator" />
                </div>
                <div className="min-w-0">
                  <div className="font-medium text-neutral-900 dark:text-white text-xs truncate leading-snug">
                    {authSession.user.name}
                  </div>
                  <div className="text-xs text-neutral-600 dark:text-neutral-400 font-mono font-medium truncate leading-tight">
                    {authSession.user.role.replace("_", " ")}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsMobileNavOpen(false);
                  handleLogout();
                }}
                className="p-1.5 rounded-lg bg-white dark:bg-black hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:text-rose-600 dark:hover:text-rose-400 transition-colors shrink-0"
                title="Sign Out Session"
                aria-label="Sign Out Session"
              >
                <LogOut size={14} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* MAIN VIEWPORT */}
      <main className="flex-1 min-w-0 md:h-full p-4 sm:p-5 lg:p-7 space-y-6 overflow-y-auto custom-scrollbar">
        {/* HEADER */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 md:pb-6 border-b border-neutral-200 dark:border-neutral-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="hidden md:flex p-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0"
              title={isSidebarCollapsed ? "Expand Sidebar (Ctrl+B)" : "Collapse Sidebar (Ctrl+B)"}
              aria-label={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed ? <PanelLeft size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <button
              type="button"
              onClick={() => setIsMobileNavOpen(true)}
              className="flex md:hidden p-2 rounded-md border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shrink-0"
              title="Open Navigation"
              aria-label="Open Navigation"
            >
              <Menu size={18} />
            </button>
            <div>
              <h1 className="font-serif text-2xl font-semibold text-neutral-900 dark:text-white capitalize">
                {TAB_TITLES[activeTab] || activeTab}
              </h1>
              <p className="text-sm text-neutral-600 dark:text-neutral-400 font-sans mt-0.5">
                {TAB_SUBTITLES[activeTab] || "Muschio Fragrance Store Management"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-2.5 min-w-0 shrink-0">
            {/* Live Sync Status Toggle */}
            <button
              onClick={() => setIsLiveActive(!isLiveActive)}
              title={isLiveActive ? "Live sync active (Click to pause)" : "Live sync paused (Click to resume)"}
              className={`flex items-center gap-2 px-3 py-1.5 border rounded-md text-xs font-mono font-medium transition-colors ${isLiveActive
                ? "bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300"
                : "bg-neutral-200 dark:bg-neutral-800 border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                }`}
            >
              <span className="relative flex h-2 w-2">
                {isLiveActive && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                )}
                <span className={`relative inline-flex rounded-full h-2 w-2 ${isLiveActive ? "bg-emerald-500" : "bg-neutral-400"}`}></span>
              </span>
              <span className="hidden md:inline">{isLiveActive ? "Real-Time Sync" : "Sync Paused"}</span>
            </button>

            {/* Audio Ambient Alert Toggle */}
            <button
              onClick={() => setIsAudioEnabled(!isAudioEnabled)}
              title={isAudioEnabled ? "Audio chimes active (Click to mute)" : "Audio muted (Click to enable luxury chime)"}
              className={`p-2 border rounded-md transition-colors ${isAudioEnabled
                ? "bg-white dark:bg-black border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white"
                : "bg-neutral-100 dark:bg-neutral-900 border-neutral-200 dark:border-neutral-800 text-neutral-400"
                }`}
            >
              {isAudioEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>

            {/* Notification Bell with Live Dropdown */}
            <div className="relative" ref={notificationRef}>
              <button
                onClick={() => setIsNotificationOpen(!isNotificationOpen)}
                title="Real-Time Orders & Concierge Notifications"
                className="relative p-2 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors shadow-sm"
              >
                {liveEvents.filter((e) => !e.read).length > 0 ? (
                  <BellRing size={15} className="text-amber-500 animate-pulse" />
                ) : (
                  <Bell size={15} />
                )}
                {liveEvents.filter((e) => !e.read).length > 0 && (
                  <span className="absolute -top-1 -right-1 bg-black text-white dark:bg-white dark:text-black font-bold text-xs px-1.5 py-0.5 rounded-full border border-neutral-400">
                    {liveEvents.filter((e) => !e.read).length}
                  </span>
                )}
              </button>

              {/* Notification Popover */}
              {isNotificationOpen && (
                <div className="absolute right-0 mt-2 w-[calc(100vw-2rem)] max-w-sm sm:w-96 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 rounded-lg shadow-2xl z-50 overflow-hidden font-sans">
                  <div className="p-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between bg-neutral-50 dark:bg-neutral-900">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-neutral-900 dark:text-white">Live Activity Stream</span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-medium">
                        {liveEvents.length} events
                      </span>
                    </div>
                    {liveEvents.length > 0 && (
                      <button
                        onClick={() => {
                          setLiveEvents((prev) => prev.map((e) => ({ ...e, read: true })));
                        }}
                        className="text-xs text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white transition-colors font-medium"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-neutral-200 dark:divide-neutral-800 text-xs">
                    {liveEvents.length === 0 ? (
                      <div className="p-6 text-center text-neutral-500 text-xs space-y-1">
                        <Clock size={20} className="mx-auto mb-1 opacity-50" />
                        <div>No new events received yet.</div>
                        <div className="text-xs text-neutral-600 dark:text-neutral-400">Live tracker is listening for orders, cancellations, and enquiries.</div>
                      </div>
                    ) : (
                      liveEvents.map((evt) => {
                        const p = evt.payload || {};
                        const isOrder = evt.eventName.startsWith("ORDER_");
                        const isCancel = evt.eventName === "ORDER_CANCELLED";
                        return (
                          <div
                            key={evt.id}
                            className={`p-3 transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-900 ${!evt.read ? "bg-neutral-50/50 dark:bg-neutral-900/50" : ""
                              }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`text-xs uppercase font-bold tracking-wider px-2 py-0.5 rounded font-mono ${isCancel
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                  : isOrder
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                    : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                                  }`}
                              >
                                {evt.eventName.replace("_", " ")}
                              </span>
                              <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                                {new Date(evt.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                              </span>
                            </div>
                            <div className="font-semibold text-neutral-900 dark:text-white mt-1">
                              {p.orderNumber || p.name || "Event Alert"}
                            </div>
                            <div className="text-xs text-neutral-700 dark:text-neutral-300 line-clamp-2 mt-0.5">
                              {p.reason || p.message || `Total: ${p.totalAmount || 0} ${p.currency || "AED"} • ${p.customerName || ""}`}
                            </div>
                            <div className="mt-2 flex items-center justify-between">
                              <button
                                onClick={() => {
                                  setActiveTab(isOrder ? "orders" : "enquiries");
                                  setIsNotificationOpen(false);
                                }}
                                className="text-xs font-medium underline text-neutral-800 dark:text-neutral-200 hover:text-black dark:hover:text-white"
                              >
                                View in {isOrder ? "Orders" : "Enquiries"} →
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={() => setAdminTheme(adminTheme === "light" ? "dark" : "light")}
              className="px-3 py-1.5 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-xs font-medium text-neutral-800 dark:text-neutral-200 hover:text-black dark:hover:text-white rounded-md flex items-center gap-2 transition-colors shadow-sm"
              title="Toggle Monochromatic Black & White Theme"
            >
              <span
                className={`w-2 h-2 rounded-full border border-neutral-400 ${adminTheme === "light" ? "bg-white" : "bg-black"
                  }`}
              />
              <span className="capitalize">{adminTheme} (B&W)</span>
            </button>

            <div className="hidden sm:block px-3 py-1.5 bg-neutral-100 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-xs font-mono font-medium text-neutral-700 dark:text-neutral-300 rounded-md">
              UAE: 5.0% VAT
            </div>

            {/* Quick Add Banner Button (Desktop Navigation Header) */}
            <button
              type="button"
              onClick={handleOpenAddBanner}
              className="px-3.5 py-1.5 bg-neutral-900 hover:bg-black dark:bg-neutral-100 dark:text-black dark:hover:bg-white text-white font-medium text-xs font-sans transition-all flex items-center gap-1.5 rounded-md shadow-sm shrink-0"
              title="Add New Campaign Banner or Hero Slider"
            >
              <Plus size={14} />
              <span>Add Banner</span>
            </button>

            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-1.5 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white font-medium text-xs font-sans transition-all flex items-center gap-1.5 rounded-md shadow-sm"
            >
              <Sparkles size={14} />
              <span>Live Storefront ↗</span>
            </a>
          </div>
        </header>

        {/* 1. EXECUTIVE DASHBOARD */}
        {activeTab === "customers" && authSession?.token && (
          <Suspense fallback={<div className="flex min-h-48 items-center justify-center gap-2 text-sm text-neutral-500"><Loader2 size={18} className="animate-spin" />Loading customer tools…</div>}>
            <CustomerManager
              authToken={authSession.token}
              onOpenOrder={(orderNumber) => {
                const matchingOrder = orders.find((order) => order.number === orderNumber || order.orderNumber === orderNumber);
                if (matchingOrder) {
                  setSelectedOrderForDetail(matchingOrder);
                  setShowOrderDetailModal(true);
                  return;
                }
                setOrderSearch(orderNumber);
                setActiveTab("orders");
              }}
            />
          </Suspense>
        )}
        {activeTab === "dashboard" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="text-xs uppercase tracking-wider font-semibold text-neutral-600 dark:text-neutral-400">Total Net Revenue (MTD)</span>
                <div className="font-serif text-3xl text-neutral-900 dark:text-white font-light">
                  {Number(dashboardMetrics?.totalRevenue ?? totalRevenueFromOrders).toLocaleString()} AED
                </div>
                <div className="text-emerald-500 text-xs flex items-center gap-1 font-mono font-medium">
                  <TrendingUp size={12} />
                  <span>Verified captured sales</span>
                </div>
              </div>

              <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="text-xs uppercase tracking-wider font-semibold text-neutral-600 dark:text-neutral-400">All Orders</span>
                <div className="font-serif text-3xl text-amber-500 dark:text-amber-400 font-light">
                  {dashboardMetrics?.totalOrders ?? "—"} Orders
                </div>
                <div className="text-neutral-600 dark:text-neutral-400 text-xs font-mono">All order statuses</div>
              </div>

              <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="text-xs uppercase tracking-wider font-semibold text-neutral-600 dark:text-neutral-400">Published Products</span>
                <div className="font-serif text-3xl text-emerald-500 dark:text-emerald-400 font-light">
                  {dashboardMetrics?.totalProducts ?? "—"} Products
                </div>
                <div className="text-neutral-600 dark:text-neutral-400 text-xs font-mono">{dashboardMetrics?.draftProducts ?? "—"} drafts · {totalStockUnits} sealed + {totalTesterUnits} testers</div>
              </div>

              <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="text-xs uppercase tracking-wider font-semibold text-neutral-600 dark:text-neutral-400">Pending Returns</span>
                <div className="font-serif text-3xl text-purple-400 font-light">{returns.length} Cases</div>
                <div className="text-neutral-600 dark:text-neutral-400 text-xs">Awaiting inspection</div>
              </div>
            </div>

            {/* Executive Quick Actions & Storefront Management */}
            <div className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-900 pb-3">
                <div>
                  <h3 className="font-serif text-sm font-semibold text-neutral-900 dark:text-white tracking-wide">
                    Executive Quick Actions & Campaign Launch
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    Direct shortcuts to launch hero campaigns, add new fragrances, and manage inventory.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono px-2 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 font-medium border border-neutral-200 dark:border-neutral-700">
                    {banners.length} active banners · {dashboardMetrics?.allProducts ?? "—"} total products
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                {/* 1. Add Banner Shortcut */}
                <button
                  type="button"
                  onClick={handleOpenAddBanner}
                  className="p-3.5 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-800 rounded text-left transition-all group flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded bg-black text-white dark:bg-white dark:text-black flex items-center justify-center">
                      <ImageIcon size={15} />
                    </div>
                    <span className="text-xs font-mono uppercase text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded">
                      Campaigns
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white group-hover:text-black dark:group-hover:text-white flex items-center gap-1">
                      <span>+ Add New Banner</span>
                      <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1 mt-0.5">
                      Hero slider, offer deal, or promo bar
                    </p>
                  </div>
                </button>

                {/* 2. Add Product Shortcut */}
                <button
                  type="button"
                  onClick={handleOpenAddProduct}
                  className="p-3.5 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-800 rounded text-left transition-all group flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded bg-black text-white dark:bg-white dark:text-black flex items-center justify-center">
                      <Package size={15} />
                    </div>
                    <span className="text-xs font-mono uppercase text-neutral-700 dark:text-neutral-300 font-medium bg-neutral-200 dark:bg-neutral-800 px-2 py-0.5 rounded">
                      Catalog
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white group-hover:text-black dark:group-hover:text-white flex items-center gap-1">
                      <span>+ Add New Product</span>
                      <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1 mt-0.5">
                      Publish single fragrance
                    </p>
                  </div>
                </button>

                {/* 3. Bulk Excel Upload */}
                <button
                  type="button"
                  onClick={() => setShowCsvModal(true)}
                  className="p-3.5 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-800 rounded text-left transition-all group flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded bg-emerald-700 text-white flex items-center justify-center">
                      <Upload size={15} />
                    </div>
                    <span className="text-xs font-mono uppercase text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded font-medium">
                      Bulk Import
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white group-hover:text-black dark:group-hover:text-white flex items-center gap-1">
                      <span>Bulk Excel Upload</span>
                      <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1 mt-0.5">
                      Import multiple products via XLSX / CSV
                    </p>
                  </div>
                </button>

                {/* 4. Manage Banners CMS */}
                <button
                  type="button"
                  onClick={() => setActiveTab("banners")}
                  className="p-3.5 bg-neutral-50 dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800/80 border border-neutral-200 dark:border-neutral-800 rounded text-left transition-all group flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="flex items-center justify-between w-full">
                    <div className="w-8 h-8 rounded bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 flex items-center justify-center">
                      <Sparkles size={15} />
                    </div>
                    <span className="text-xs font-mono uppercase text-neutral-700 dark:text-neutral-300 font-medium bg-neutral-200 dark:bg-neutral-800 px-2 py-0.5 rounded">
                      CMS
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-neutral-900 dark:text-white group-hover:text-black dark:group-hover:text-white flex items-center gap-1">
                      <span>Manage All Banners</span>
                      <ArrowRight size={12} className="opacity-0 group-hover:opacity-100 transition-opacity" />
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1 mt-0.5">
                      Reorder sections & edit active sliders
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Quick Status Bar */}
            <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded flex items-center justify-between text-xs">
              <div className="flex items-center gap-4">
                <span className="text-neutral-500 dark:text-neutral-400">Storefront Social Status:</span>
                <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Instagram ({storeSettings.instagramHandle}) & WhatsApp Connected
                </span>
              </div>
              <button
                onClick={() => setActiveTab("settings")}
                className="text-accent hover:underline text-xs flex items-center gap-1"
              >
                <span>Edit Social Links & Hotline</span>
                <span>→</span>
              </button>
            </div>
          </div>
        )}

        {/* 2. PRODUCTS */}
        {activeTab === "products" && (
          <div className="space-y-6">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">All products: {dashboardMetrics?.allProducts ?? "—"} · Published: {dashboardMetrics?.totalProducts ?? "—"} · Drafts: {dashboardMetrics?.draftProducts ?? "—"}</p>
            {productsLoadState === "loading" && <p className="text-xs text-neutral-500">Loading product list…</p>}
            {productsLoadState === "error" && <p className="text-xs text-amber-700 dark:text-amber-300">Product list could not be loaded. The totals above are from the server; refresh to retry.</p>}
            {productsLoadState === "ready" && dashboardMetrics?.allProducts !== undefined && products.length < dashboardMetrics.allProducts && <p className="text-xs text-amber-700 dark:text-amber-300">Showing {products.length} loaded products of {dashboardMetrics.allProducts} total. Refresh to update the list.</p>}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-2.5 flex-1 max-w-xl">
                <div className="relative flex-1 min-w-[220px]">
                  <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                  <input
                    type="text"
                    placeholder="Search by SKU, product name, or brand..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600 shadow-sm"
                  />
                </div>

                {/* Filter by Tag Dropdown */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Tag size={13} className="text-neutral-500" />
                  <select
                    value={selectedTagFilter}
                    onChange={(e) => setSelectedTagFilter(e.target.value)}
                    className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white px-2.5 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600 shadow-sm"
                  >
                    <option value="ALL">All Tags ({tags.length})</option>
                    {tags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Filter by Scent Profile Dropdown */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <Compass size={13} className="text-amber-500" />
                  <select
                    value={selectedScentProfileFilter}
                    onChange={(e) => setSelectedScentProfileFilter(e.target.value)}
                    className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white px-2.5 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600 shadow-sm"
                  >
                    <option value="ALL">All Profiles ({scentProfiles.length})</option>
                    {scentProfiles.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.nameEn} ({sp.productCount ?? 0})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => void exportCatalogToExcel(products, "muschio_catalog_export.xlsx")}
                  className="px-3.5 py-2 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-xs font-medium rounded flex items-center gap-2 border border-neutral-300 dark:border-neutral-700 transition-colors shadow-sm"
                  title="Export all loaded products to Excel (.xlsx) for editing and re-import"
                >
                  <FileSpreadsheet size={15} className="text-blue-600 dark:text-blue-400" />
                  <span className="font-semibold">Export Excel</span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadTemplateDirect}
                  className="px-3.5 py-2 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-900 dark:text-neutral-100 text-xs font-medium rounded flex items-center gap-2 border border-neutral-300 dark:border-neutral-700 transition-colors shadow-sm"
                  title="Download clean Excel (.xlsx) template for bulk import"
                >
                  <FileSpreadsheet size={15} className="text-emerald-600 dark:text-emerald-400" />
                  <span className="font-semibold">Download Excel Template</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCsvModal(true)}
                  className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-600 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium rounded flex items-center gap-2 transition-all shadow-sm"
                  title="Upload products in bulk via Excel (.xlsx) or CSV"
                >
                  <Upload size={14} />
                  <span className="font-semibold">Bulk Excel Upload</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenAddProduct}
                  className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Plus size={14} />
                  <span>Add Product</span>
                </button>
              </div>
            </div>

            {/* Bulk Actions Floating Bar */}
            {selectedProductIds.length > 0 && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-lg flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-xs text-amber-900 dark:text-amber-200">
                    {selectedProductIds.length} fragrance{selectedProductIds.length > 1 ? "s" : ""} selected
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="text-[11px] text-amber-700 dark:text-amber-400 hover:underline"
                  >
                    Deselect All
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulkScentModal(true)}
                    className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-500 text-white rounded font-semibold text-xs flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Compass size={13} />
                    <span>Assign Scent Profiles</span>
                  </button>
                </div>
              </div>
            )}

            {/* MOBILE PRODUCTS CARDS (< md) */}
            <div className="space-y-3 md:hidden">
              {filteredProducts.length === 0 ? (
                <div className="p-8 text-center text-neutral-500 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  No products matching your search criteria.
                </div>
              ) : (
                paginatedAdminProducts.map((p) => (
                  <div
                    key={p.id}
                    className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-14 h-14 rounded-md border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 overflow-hidden shrink-0 flex items-center justify-center p-1">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.name} className="w-full h-full object-contain" />
                        ) : (
                          <Package size={20} className="text-neutral-400" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-sm text-neutral-900 dark:text-white truncate block">
                            {p.name}
                          </span>
                          <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200">
                            {p.brand}
                          </span>
                        </div>
                        {p.nameAr && (
                          <span className="text-neutral-600 dark:text-neutral-400 text-xs block truncate mt-0.5" dir="rtl">
                            {p.nameAr}
                          </span>
                        )}
                        <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400 block mt-0.5">
                          SKU: {p.sku}
                        </span>
                        {p.tags && p.tags.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            {p.tags.slice(0, 3).map((tg) => (
                              <span
                                key={tg.id || tg.slug}
                                className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700"
                              >
                                {tg.colorHex && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full"
                                    style={{ backgroundColor: tg.colorHex }}
                                  />
                                )}
                                <span>{tg.nameEn}</span>
                              </span>
                            ))}
                            {p.tags.length > 3 && (
                              <span className="text-xs text-neutral-500 font-mono">+{p.tags.length - 3}</span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-900 text-xs">
                      <div>
                        <span className="font-mono font-bold text-sm text-neutral-900 dark:text-white block">
                          {p.price}
                        </span>
                        <span className="text-xs text-neutral-600 dark:text-neutral-400">
                          {p.variants?.length ? `${p.variants.length} volume sizes` : `${p.volumeMl || 100}ml`}
                        </span>
                      </div>
                      <div className="text-end">
                        <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold block text-xs">
                          {p.stock} sealed ({p.warehouse || "DXB-MAIN"})
                        </span>
                        <span className="text-xs text-purple-600 dark:text-purple-400 font-mono font-medium">
                          +{p.testerStock || 0} testers
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-900 gap-2">
                      <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold rounded flex items-center gap-1">
                        <CheckCircle2 size={12} className="text-emerald-500" />
                        <span>SEO Ready</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenEditProduct(p)}
                          className="px-2.5 py-1.5 rounded bg-black dark:bg-white text-white dark:text-black font-semibold text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Edit3 size={12} />
                          <span>Edit</span>
                        </button>
                        <a
                          href={`/en/product/${p.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white"
                          title="View Live Page"
                        >
                          <ExternalLink size={13} />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id, p.name)}
                          className="p-1.5 rounded border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Delete Product"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* DESKTOP & LAPTOP PRODUCTS TABLE (hidden on mobile, visible md+) */}
            <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto rounded-lg shadow-sm">
              <table className="w-full text-start text-xs font-sans min-w-[1100px]">
                <thead className="bg-neutral-50 dark:bg-neutral-900/60 text-neutral-700 dark:text-neutral-300 font-semibold uppercase tracking-wider text-xs border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="w-10 py-3.5 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0}
                        onChange={toggleSelectAllProducts}
                        className="rounded border-neutral-300 text-amber-600 focus:ring-amber-500 h-3.5 w-3.5 cursor-pointer"
                        title="Select All"
                      />
                    </th>
                    <th className="py-3.5 px-4 text-start min-w-[260px]">Product (EN / AR)</th>
                    <th className="py-3.5 px-4 text-start min-w-[160px]">URL Slug</th>
                    <th className="py-3.5 px-4 text-start min-w-[160px]">Brand & House</th>
                    <th className="py-3.5 px-4 text-start min-w-[150px]">Scent Notes</th>
                    <th className="py-3.5 px-4 text-start min-w-[140px]">Price & Sizes</th>
                    <th className="py-3.5 px-4 text-start min-w-[160px]">Stock & Warehouse</th>
                    <th className="py-3.5 px-4 text-start min-w-[110px]">Status</th>
                    <th className="py-3.5 px-4 text-end min-w-[100px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-neutral-500 font-sans">
                        No products found in the catalog. Click "Add Product" or "Bulk Excel Upload" to add items.
                      </td>
                    </tr>
                  ) : (
                    paginatedAdminProducts.map((p) => (
                      <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors">
                        <td className="w-10 py-3.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={selectedProductIds.includes(p.id)}
                            onChange={() => toggleSelectProduct(p.id)}
                            className="rounded border-neutral-300 text-amber-600 focus:ring-amber-500 h-3.5 w-3.5 cursor-pointer"
                          />
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900 overflow-hidden shrink-0 flex items-center justify-center p-0.5">
                              {p.imageUrl ? (
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <Package size={16} className="text-neutral-400" />
                              )}
                            </div>
                            <div>
                              <span className="font-semibold text-neutral-900 dark:text-white block">{p.name}</span>
                              {p.nameAr && (
                                <span className="text-neutral-600 dark:text-neutral-400 text-xs block" dir="rtl">
                                  {p.nameAr}
                                </span>
                              )}
                              <span className="text-neutral-600 dark:text-neutral-400 font-mono text-xs block mt-0.5">{p.sku}</span>
                              {p.tags && p.tags.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 mt-1">
                                  {p.tags.slice(0, 3).map((tg) => (
                                    <span
                                      key={tg.id || tg.slug}
                                      className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700"
                                    >
                                      {tg.colorHex && (
                                        <span
                                          className="w-1.5 h-1.5 rounded-full"
                                          style={{ backgroundColor: tg.colorHex }}
                                        />
                                      )}
                                      <span>{tg.nameEn}</span>
                                    </span>
                                  ))}
                                  {p.tags.length > 3 && (
                                    <span className="text-xs text-neutral-500 font-mono">+{p.tags.length - 3}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs">
                          <div className="flex items-center gap-1 text-neutral-600 dark:text-neutral-400">
                            <span className="text-neutral-500">/product/</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">{p.slug}</span>
                          </div>
                          <span className="text-xs text-neutral-600 dark:text-neutral-400 font-sans block mt-0.5">
                            {p.concentration || "Extrait de Parfum"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <button
                            onClick={() => {
                              setActiveTab("brands");
                              setBrandSearch(p.brand);
                            }}
                            className="text-neutral-900 dark:text-neutral-100 font-medium hover:text-accent hover:underline flex items-center gap-1"
                            title="View brand details"
                          >
                            <span>{p.brand}</span>
                            <Award size={11} className="text-amber-400" />
                          </button>
                          <span className="text-xs text-neutral-600 dark:text-neutral-400 block font-mono mt-0.5">
                            {p.scentFamily || "Woody Amber"}
                          </span>
                          {p.perfumer && (
                            <span className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1 mt-0.5" title={`Master Perfumer: ${p.perfumer}`}>
                              <Sparkles size={10} className="text-amber-500 shrink-0" />
                              <span className="truncate max-w-[130px] font-sans">Nose: {p.perfumer}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div className="space-y-0.5">
                            <span className="text-neutral-800 dark:text-neutral-200 block font-medium">
                              Top ({p.topNotes?.length || 0}) • Heart ({p.heartNotes?.length || 0}) • Base ({p.baseNotes?.length || 0})
                            </span>
                            {p.topNotes && p.topNotes.length > 0 && (
                              <span className="text-neutral-600 dark:text-neutral-400 text-xs block truncate max-w-xs">
                                Opening: {p.topNotes.slice(0, 2).join(", ")}
                              </span>
                            )}
                            {p.scentProfiles && p.scentProfiles.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1 mt-1">
                                {p.scentProfiles.slice(0, 3).map((sp) => (
                                  <span
                                    key={sp.id || sp.slug}
                                    className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-700"
                                  >
                                    <span
                                      className="w-1.5 h-1.5 rounded-full shrink-0"
                                      style={{ backgroundColor: sp.colorHex || "#78350f" }}
                                    />
                                    <span>{sp.nameEn}</span>
                                  </span>
                                ))}
                                {p.scentProfiles.length > 3 && (
                                  <span className="text-[10px] text-neutral-500 font-mono">+{p.scentProfiles.length - 3}</span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono">
                          <div className="font-semibold text-neutral-900 dark:text-white text-sm">{p.price}</div>
                          {p.variants && p.variants.length > 0 ? (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {p.variants.map((v, i) => {
                                const orig = Number(v.regularPrice ?? v.price);
                                const hasDisc = v.discountPrice && Number(v.discountPrice) < orig;
                                return (
                                  <span
                                    key={v.id || i}
                                    className={`text-xs px-2 py-0.5 rounded border font-mono ${v.isDefault
                                      ? "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40 font-medium"
                                      : "bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700"
                                      }`}
                                    title={`${v.sku} - ${v.volume}: ${hasDisc ? `${v.discountPrice} AED (MRP: ${orig} AED)` : `${orig} AED`} | Stock: ${v.stockQuantity}`}
                                  >
                                    {v.volume}
                                    {hasDisc && <span className="ms-0.5 text-emerald-600 dark:text-emerald-400 font-bold">%</span>}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-xs text-neutral-600 dark:text-neutral-400 block">{p.volumeMl || 100}ml</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-mono">
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium block text-xs">
                            {p.stock} sealed ({p.warehouse || "DXB-MAIN"})
                          </span>
                          {p.variants && p.variants.length > 1 && (
                            <span className="text-neutral-600 dark:text-neutral-400 text-xs block">
                              Total: {p.variants.reduce((sum, v) => sum + (Number(v.stockQuantity) || 0), 0)} bottles
                            </span>
                          )}
                          <span className="text-purple-600 dark:text-purple-400 text-xs block mt-0.5 font-medium">
                            +{p.testerStock} testers
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 border border-neutral-200 dark:border-neutral-800 text-xs font-semibold rounded flex items-center gap-1 w-fit">
                            <CheckCircle2 size={12} className="text-emerald-500" />
                            <span>SEO Ready</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-end">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenEditProduct(p)}
                              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="Edit Product"
                            >
                              <Edit3 size={14} />
                            </button>
                            <a
                              href={`/en/product/${p.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="View Storefront Page"
                            >
                              <ExternalLink size={14} />
                            </a>
                            <button
                              onClick={() => handleDeleteProduct(p.id, p.name)}
                              className="p-1.5 text-neutral-500 hover:text-rose-500 rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="Delete Product"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Admin Product Pagination Bar */}
            {totalAdminProductPages > 1 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg text-xs font-sans shadow-sm">
                <div className="text-neutral-500">
                  Showing {(adminProductPage - 1) * ADMIN_PRODUCTS_PER_PAGE + 1}–{Math.min(adminProductPage * ADMIN_PRODUCTS_PER_PAGE, filteredProducts.length)} of {filteredProducts.length} items
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={adminProductPage <= 1}
                    onClick={() => setAdminProductPage((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                  >
                    Previous
                  </button>
                  <span className="px-2 text-neutral-600 dark:text-neutral-400 font-medium">
                    Page {adminProductPage} of {totalAdminProductPages}
                  </span>
                  <button
                    type="button"
                    disabled={adminProductPage >= totalAdminProductPages}
                    onClick={() => setAdminProductPage((p) => Math.min(totalAdminProductPages, p + 1))}
                    className="px-3 py-1.5 rounded border border-neutral-200 dark:border-neutral-800 disabled:opacity-30 disabled:cursor-not-allowed hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}

            {showProductModal && (
              <div
                className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
                onClick={() => setShowProductModal(false)}
              >
                <div
                  className="bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 w-full max-w-2xl p-6 space-y-4 rounded-lg shadow-2xl max-h-[92vh] overflow-y-auto my-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                    <div>
                      <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-medium">
                        {editingProductId ? "Edit Product" : "Add Product"}
                      </h3>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400">
                        {editingProductId ? "Update product details, pricing, descriptions, and SEO meta tags" : "Product details, pricing, descriptions, and SEO meta tags"}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        setShowProductModal(false);
                        setEditingProductId(null);
                      }}
                      className="text-neutral-500 hover:text-black dark:hover:text-white p-1 rounded transition-colors"
                      title="Close Modal"
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <div className="space-y-4 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">SKU Code *</label>
                        <input
                          type="text"
                          placeholder="e.g. AMO-INT53-100"
                          value={productForm.sku || ""}
                          onChange={(e) => setProductForm({ ...productForm, sku: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-mono focus:outline-none focus:border-black dark:focus:border-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Brand *</label>
                        <select
                          value={productForm.brand || ""}
                          onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded focus:outline-none focus:border-black dark:focus:border-white"
                        >
                          {brands.map((b) => (
                            <option key={b.id} value={b.name}>
                              {b.name} ({b.countryEn})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Product Name (English) *</label>
                      <input
                        type="text"
                        placeholder="e.g. Royal Taif Extrait de Parfum"
                        value={productForm.name || ""}
                        onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
                        className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded focus:outline-none focus:border-black dark:focus:border-white"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Product Name (Arabic)</label>
                      <input
                        type="text"
                        dir="rtl"
                        placeholder="e.g. ورد الطائف إكستريت دي بارفان"
                        value={productForm.nameAr || ""}
                        onChange={(e) => setProductForm({ ...productForm, nameAr: e.target.value })}
                        className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded focus:outline-none focus:border-black dark:focus:border-white"
                      />
                    </div>

                    <label className="flex items-center gap-2.5 p-3 rounded border border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={productForm.isFeatured}
                        onChange={(e) => setProductForm({ ...productForm, isFeatured: e.target.checked })}
                        className="h-4 w-4 rounded border-neutral-300 text-amber-600 focus:ring-amber-500"
                      />
                      <span>
                        <span className="block font-semibold text-neutral-900 dark:text-white">Show in Curated Picks</span>
                        <span className="block text-xs text-neutral-600 dark:text-neutral-400">Include this published product in the storefront featured-products section.</span>
                      </span>
                    </label>

                    {/* Olfactory Scent Family & Concentration */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Scent Family (Olfactory Classification) *</label>
                        <select
                          value={productForm.scentFamily || "Woody Amber"}
                          onChange={(e) => setProductForm({ ...productForm, scentFamily: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        >
                          <option value="Woody Amber">Woody Amber (خشب العنبر)</option>
                          <option value="Amber Floral">Amber Floral (عنبر زهري)</option>
                          <option value="Fresh Aromatic Citrus">Fresh Aromatic Citrus (حمضيات أروماتية)</option>
                          <option value="Woody Amber Oud">Woody Amber Oud (عود خشب العنبر)</option>
                          <option value="Leather & Smoke">Leather & Smoke (جلدي دخاني)</option>
                          <option value="Oriental Spicy">Oriental Spicy (شرقي حار)</option>
                          <option value="Gourmand & Vanilla">Gourmand & Vanilla (غورماند وفانيليا)</option>
                          <option value="Chypre Floral">Chypre Floral (شبر زهري)</option>
                          <option value="Aquatic & Fresh">Aquatic & Fresh (مائي منعش)</option>
                          <option value="Floral">Floral (زهري)</option>
                          <option value="Woody">Woody (خشبي)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Concentration *</label>
                        <select
                          value={productForm.concentration || "EXTRAIT_DE_PARFUM"}
                          onChange={(e) => setProductForm({ ...productForm, concentration: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        >
                          <option value="EXTRAIT_DE_PARFUM">Extrait de Parfum (30-53%)</option>
                          <option value="EXTRAIT_DE_PARFUM">Parfum Pure (20-30%)</option>
                          <option value="EAU_DE_PARFUM">Eau de Parfum (15-20%)</option>
                          <option value="EAU_DE_TOILETTE">Eau de Toilette (5-15%)</option>
                          <option value="EAU_DE_COLOGNE">Eau de Cologne (2-4%)</option>
                          <option value="PARFUM_OIL">Pure Attar / Perfume Oil</option>
                          <option value="ATTAR">Artisanal Attar</option>
                          <option value="DISCOVERY_SET">Discovery Set</option>
                        </select>
                      </div>
                    </div>

                    {/* Searchable Tags & Curations Multi-Select */}
                    <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded">
                      <SearchableTagSelect
                        allTags={tags}
                        selectedTagIds={productForm.tagIds || []}
                        onChange={(newIds) => setProductForm({ ...productForm, tagIds: newIds })}
                        onCreateTag={handleInlineCreateTag}
                      />
                    </div>

                    {/* Scent Profiles Multi-Select (Allow each fragrance to belong to multiple scent profiles without primary or secondary classification) */}
                    <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded">
                      <SearchableScentProfileSelect
                        allProfiles={scentProfiles}
                        selectedProfileIds={productForm.scentProfileIds || []}
                        onChange={(newIds) => setProductForm({ ...productForm, scentProfileIds: newIds })}
                      />
                    </div>

                    {/* Master Perfumer(s) / Nose Details */}
                    <div className="p-3.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                          <Award size={14} />
                          <span>Master Perfumer(s) / Nose (الأنف العطري)</span>
                        </span>
                        <span className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">Storefront: Maison & Perfumer Details</span>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-neutral-800 dark:text-neutral-200 text-xs font-medium">
                            Perfumer Names (multiple names can be written separated by commas)
                          </label>
                          <span className="text-xs text-amber-600 dark:text-amber-400 font-sans">Multiple Noses Supported</span>
                        </div>
                        <input
                          type="text"
                          placeholder="e.g. Pierre Negrin, Renaud Salmon, Karine Vinchon"
                          value={productForm.perfumer || ""}
                          onChange={(e) => setProductForm({ ...productForm, perfumer: e.target.value })}
                          className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>

                      {/* Interactive Perfumer Badges */}
                      {(productForm.perfumer || "").trim() && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-xs text-neutral-600 dark:text-neutral-400">Tagged Perfumers:</span>
                          {productForm.perfumer
                            .split(",")
                            .map((s) => s.trim())
                            .filter(Boolean)
                            .map((name, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-medium"
                              >
                                <span>{name}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const filtered = productForm.perfumer
                                      .split(",")
                                      .map((s) => s.trim())
                                      .filter((s) => s && s.toLowerCase() !== name.toLowerCase());
                                    setProductForm({ ...productForm, perfumer: filtered.join(", ") });
                                  }}
                                  className="text-amber-600 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-200 transition-colors ml-0.5"
                                  title={`Remove ${name}`}
                                >
                                  <X size={11} />
                                </button>
                              </span>
                            ))}
                        </div>
                      )}

                      {/* Quick-Add Renowned Noses */}
                      <div className="pt-1 border-t border-neutral-200 dark:border-neutral-800/80">
                        <span className="text-xs text-neutral-600 dark:text-neutral-400 block mb-1.5 font-medium">Quick-Add Master Perfumer:</span>
                        <div className="flex flex-wrap gap-1">
                          {[
                            "Pierre Negrin",
                            "Francis Kurkdjian",
                            "Quentin Bisch",
                            "Dominique Ropion",
                            "Roja Dove",
                            "Chris Maurice",
                            "Alberto Morillas",
                            "Renaud Salmon",
                            "Karine Vinchon",
                          ].map((perfumerSuggestion) => {
                            const currentPerfumers = (productForm.perfumer || "")
                              .split(",")
                              .map((s) => s.trim().toLowerCase())
                              .filter(Boolean);
                            const isAlreadyAdded = currentPerfumers.includes(perfumerSuggestion.toLowerCase());
                            return (
                              <button
                                key={perfumerSuggestion}
                                type="button"
                                onClick={() => {
                                  if (isAlreadyAdded) return;
                                  const currentList = (productForm.perfumer || "")
                                    .split(",")
                                    .map((s) => s.trim())
                                    .filter(Boolean);
                                  const updated = [...currentList, perfumerSuggestion].join(", ");
                                  setProductForm({ ...productForm, perfumer: updated });
                                }}
                                disabled={isAlreadyAdded}
                                className={`px-2.5 py-1 text-xs rounded transition-colors font-medium ${isAlreadyAdded
                                  ? "bg-neutral-100 dark:bg-neutral-800 text-neutral-400 border border-neutral-200 dark:border-neutral-700 cursor-default"
                                  : "bg-white dark:bg-neutral-900 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-neutral-800 dark:text-neutral-200 hover:text-amber-600 dark:hover:text-amber-300 border border-neutral-300 dark:border-neutral-700"
                                  }`}
                              >
                                {isAlreadyAdded ? `✓ ${perfumerSuggestion}` : `+ ${perfumerSuggestion}`}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-neutral-800 dark:text-neutral-200 text-xs mb-1 font-medium">Perfumer Heritage / Bio Note</label>
                        <input
                          type="text"
                          placeholder="e.g. Master French perfumer famed for architectural incense and royal extraits"
                          value={productForm.perfumerBio || ""}
                          onChange={(e) => setProductForm({ ...productForm, perfumerBio: e.target.value })}
                          className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>
                    </div>

                    {/* Editorial Product Descriptions */}
                    <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                          <FileText size={14} className="text-amber-500 dark:text-amber-400" />
                          <span>Product Editorial Descriptions</span>
                        </span>
                      </div>
                      <div>
                        <label className="block text-neutral-800 dark:text-neutral-200 mb-1 font-medium text-xs">Product Description (English)</label>
                        <textarea
                          rows={3}
                          placeholder="e.g. Formulated at a monumental 53% concentration and aged for six months in Oman. Opening with spicy oregano..."
                          value={productForm.descriptionEn || ""}
                          onChange={(e) => setProductForm({ ...productForm, descriptionEn: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded text-xs leading-relaxed focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>
                      <div>
                        <label className="block text-neutral-800 dark:text-neutral-200 mb-1 font-medium text-xs">Product Description (Arabic)</label>
                        <textarea
                          rows={3}
                          dir="rtl"
                          placeholder="e.g. بتركيز أسطوري يبلغ 53% ومعتق لمدة ستة أشهر في عُمان. يفتتح بنفحات الأوريغانو والفلفل الحار..."
                          value={productForm.descriptionAr || ""}
                          onChange={(e) => setProductForm({ ...productForm, descriptionAr: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded text-xs leading-relaxed focus:outline-none focus:border-black dark:focus:border-white font-sans"
                        />
                      </div>
                    </div>

                    {/* Dynamic Bottle Volume Variants & Warehouse Inventory Table */}
                    <div className="p-4 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Layers size={14} className="text-amber-500 dark:text-amber-400" />
                            <span className="text-xs font-semibold text-neutral-900 dark:text-white tracking-wide">
                              Multi-Volume Variants & Warehouse Inventory (أحجام العطور والمستودعات) *
                            </span>
                            <span className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded-full font-mono font-medium">
                              Dynamic Builder
                            </span>
                          </div>
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-1">
                            Configure multiple volume options per product (e.g. 30ml, 50ml, 100ml) with dual pricing (Selling Price vs. Base MRP) and warehouse inventory.
                          </p>
                        </div>
                        {/* Quick-add buttons */}
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-neutral-600 dark:text-neutral-400 font-medium">Quick Add:</span>
                          {[30, 50, 100, 200].map((volNum) => (
                            <button
                              key={volNum}
                              type="button"
                              onClick={() => {
                                const exists = productForm.variants.some((v) => Number(v.volume) === volNum || Number(v.volumeMl) === volNum);
                                if (exists) return;
                                const baseSku = productForm.sku || "FRAG";
                                const suggestedSku = `${baseSku}-${volNum}`;
                                const refBase = Number(productForm.variants[0]?.basePrice || productForm.variants[0]?.price) || 1500;
                                const ratio = volNum / 100;
                                const approxBase = Math.round((refBase * (ratio < 1 ? ratio * 1.15 : ratio * 0.95)) / 10) * 10;
                                const approxSelling = Math.round((approxBase * 0.88) / 10) * 10;
                                const newVariant: ProductVariantItem = {
                                  id: `var-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                                  sku: suggestedSku,
                                  volume: volNum,
                                  volumeMl: volNum,
                                  basePrice: approxBase,
                                  regularPrice: approxBase,
                                  price: approxSelling,
                                  stock: 15,
                                  stockQuantity: 15,
                                  warehouse: "DXB-MAIN",
                                  isDefault: false,
                                };
                                setProductForm({
                                  ...productForm,
                                  variants: [...productForm.variants, newVariant],
                                });
                              }}
                              className="px-2.5 py-1 text-xs font-mono font-medium bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-800 dark:text-neutral-200 hover:text-amber-600 dark:hover:text-amber-300 border border-neutral-300 dark:border-neutral-700 rounded transition-colors"
                            >
                              + {volNum}ml
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Variant Table */}
                      <div className="overflow-x-auto border border-neutral-300 dark:border-neutral-800 rounded-md bg-white dark:bg-neutral-950">
                        <table className="w-full text-start text-xs font-sans min-w-[720px]">
                          <thead className="bg-neutral-100 dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 uppercase tracking-wider text-xs font-semibold border-b border-neutral-300 dark:border-neutral-800">
                            <tr>
                              <th className="p-2.5 text-start font-medium">Volume (ml) *</th>
                              <th className="p-2.5 text-start font-medium">Selling Price (AED) *</th>
                              <th className="p-2.5 text-start font-medium">Base Price / Regular (AED) *</th>
                              <th className="p-2.5 text-start font-medium">Stock Quantity *</th>
                              <th className="p-2.5 text-start font-medium">Warehouse Location *</th>
                              <th className="p-2.5 text-center font-medium w-16">Default</th>
                              <th className="p-2.5 text-end font-medium w-12">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                            {productForm.variants.map((v, index) => {
                              const selling = Number(v.price) || 0;
                              const base = Number(v.basePrice ?? v.regularPrice) || 0;
                              const isOverpriced = selling > base && base > 0;
                              const isDiscounted = selling < base && base > 0 && selling > 0;
                              const savingsPct = isDiscounted ? Math.round(((base - selling) / base) * 100) : 0;
                              const currentVol = v.volume !== undefined && v.volume !== null
                                ? (typeof v.volume === "number" ? v.volume : (parseInt(String(v.volume).replace(/[^0-9]/g, "") || "100", 10) || ""))
                                : "";
                              const currentSelling = v.price !== undefined && v.price !== null
                                ? (typeof v.price === "number" ? v.price : (Number(String(v.price).replace(/[^0-9.]/g, "")) || ""))
                                : "";
                              const currentBase = v.basePrice !== undefined && v.basePrice !== null
                                ? (typeof v.basePrice === "number" ? v.basePrice : (Number(String(v.basePrice).replace(/[^0-9.]/g, "")) || ""))
                                : (v.regularPrice !== undefined && v.regularPrice !== null
                                  ? (typeof v.regularPrice === "number" ? v.regularPrice : (Number(String(v.regularPrice).replace(/[^0-9.]/g, "")) || ""))
                                  : "");
                              const currentStock = v.stock !== undefined && v.stock !== null
                                ? Number(v.stock)
                                : (v.stockQuantity !== undefined ? Number(v.stockQuantity) : 0);

                              return (
                                <tr
                                  key={v.id || index}
                                  className={`transition-colors ${v.isDefault ? "bg-amber-500/10 hover:bg-amber-500/15" : "hover:bg-neutral-50 dark:hover:bg-neutral-900"
                                    }`}
                                >
                                  {/* Volume (ml) */}
                                  <td className="p-2.5">
                                    <div className="space-y-1">
                                      <div className="relative">
                                        <input
                                          type="number"
                                          min="1"
                                          step="1"
                                          placeholder="100"
                                          value={currentVol}
                                          onChange={(e) => {
                                            const val = Number(e.target.value) || 0;
                                            const updated = [...productForm.variants];
                                            updated[index] = {
                                              ...v,
                                              volume: val,
                                              volumeMl: val,
                                            };
                                            setProductForm({ ...productForm, variants: updated });
                                          }}
                                          className="w-24 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white px-2.5 py-1.5 rounded text-xs font-mono focus:border-black dark:focus:border-white focus:outline-none"
                                          required
                                        />
                                        <span className="absolute end-2 top-2 text-xs text-neutral-500 pointer-events-none">ml</span>
                                      </div>
                                      <input
                                        type="text"
                                        placeholder={v.sku || `${productForm.sku || "SKU"}-${v.volume || 100}`}
                                        value={v.sku || ""}
                                        onChange={(e) => {
                                          const updated = [...productForm.variants];
                                          updated[index] = { ...v, sku: e.target.value };
                                          setProductForm({ ...productForm, variants: updated });
                                        }}
                                        className="w-24 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 text-xs px-2 py-0.5 rounded font-mono focus:text-neutral-900 dark:focus:text-white focus:outline-none"
                                        title="Variant SKU (optional / auto-generated)"
                                      />
                                    </div>
                                  </td>

                                  {/* Selling Price (AED) */}
                                  <td className="p-2.5">
                                    <div className="space-y-1">
                                      <input
                                        type="number"
                                        min="1"
                                        step="1"
                                        placeholder="1590"
                                        value={currentSelling}
                                        onChange={(e) => {
                                          const val = Number(e.target.value) || 0;
                                          const updated = [...productForm.variants];
                                          updated[index] = {
                                            ...v,
                                            price: val,
                                            discountPrice: val,
                                            salePrice: val,
                                          };
                                          setProductForm({ ...productForm, variants: updated });
                                        }}
                                        className={`w-32 bg-white dark:bg-neutral-900 border px-2.5 py-1.5 rounded text-xs font-mono focus:outline-none ${isOverpriced
                                          ? "border-rose-500 text-rose-600 dark:text-rose-300 ring-1 ring-rose-500/30"
                                          : isDiscounted
                                            ? "border-emerald-500/60 text-emerald-600 dark:text-emerald-300"
                                            : "border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white focus:border-black dark:focus:border-white"
                                          }`}
                                        required
                                      />
                                      {isOverpriced && (
                                        <div className="text-xs text-rose-500 font-mono font-medium">
                                          ⚠ Exceeds Base ({base} AED)
                                        </div>
                                      )}
                                      {isDiscounted && (
                                        <div className="text-xs text-emerald-600 dark:text-emerald-400 font-mono font-medium">
                                          Save {savingsPct}% ({base - selling} AED off)
                                        </div>
                                      )}
                                    </div>
                                  </td>

                                  {/* Base Price / Regular Price (AED) */}
                                  <td className="p-2.5">
                                    <input
                                      type="number"
                                      min="1"
                                      step="1"
                                      placeholder="1850"
                                      value={currentBase}
                                      onChange={(e) => {
                                        const val = Number(e.target.value) || 0;
                                        const updated = [...productForm.variants];
                                        updated[index] = {
                                          ...v,
                                          basePrice: val,
                                          regularPrice: val,
                                          originalPrice: val,
                                        };
                                        setProductForm({ ...productForm, variants: updated });
                                      }}
                                      className="w-32 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white px-2.5 py-1.5 rounded text-xs font-mono focus:border-black dark:focus:border-white focus:outline-none"
                                      required
                                    />
                                  </td>

                                  {/* Stock Quantity */}
                                  <td className="p-2.5">
                                    <input
                                      type="number"
                                      min="0"
                                      step="1"
                                      placeholder="20"
                                      value={currentStock}
                                      onChange={(e) => {
                                        const val = Math.max(0, Number(e.target.value) || 0);
                                        const updated = [...productForm.variants];
                                        updated[index] = {
                                          ...v,
                                          stock: val,
                                          stockQuantity: val,
                                        };
                                        setProductForm({ ...productForm, variants: updated });
                                      }}
                                      className="w-24 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white px-2.5 py-1.5 rounded text-xs font-mono focus:border-black dark:focus:border-white focus:outline-none"
                                      required
                                    />
                                  </td>

                                  {/* Warehouse Location */}
                                  <td className="p-2.5">
                                    <select
                                      value={v.warehouse || "DXB-MAIN"}
                                      onChange={(e) => {
                                        const updated = [...productForm.variants];
                                        updated[index] = {
                                          ...v,
                                          warehouse: e.target.value,
                                        };
                                        setProductForm({ ...productForm, variants: updated });
                                      }}
                                      className="w-36 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white px-2.5 py-1.5 rounded text-xs focus:border-black dark:focus:border-white focus:outline-none"
                                    >
                                      <option value="DXB-MAIN">DXB-MAIN (Dubai)</option>
                                      <option value="RUH-HUB">RUH-HUB (Riyadh)</option>
                                      <option value="AUH-VAULT">AUH-VAULT (Abu Dhabi)</option>
                                      <option value="JED-STORE">JED-STORE (Jeddah)</option>
                                    </select>
                                  </td>

                                  {/* Default Variant Indicator */}
                                  <td className="p-2.5 text-center">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const updated = productForm.variants.map((item, i) => ({
                                          ...item,
                                          isDefault: i === index,
                                        }));
                                        setProductForm({ ...productForm, variants: updated });
                                      }}
                                      title={v.isDefault ? "Default bottle variant (active on PDP)" : "Click to set as default bottle variant"}
                                      className={`px-2 py-1 rounded text-xs transition-colors ${v.isDefault
                                        ? "text-amber-700 dark:text-amber-400 bg-amber-500/20 font-bold border border-amber-500/40"
                                        : "text-neutral-500 hover:text-black dark:hover:text-white border border-transparent"
                                        }`}
                                    >
                                      {v.isDefault ? "★ Primary" : "Set"}
                                    </button>
                                  </td>

                                  {/* Remove Action */}
                                  <td className="p-2.5 text-end">
                                    <button
                                      type="button"
                                      disabled={productForm.variants.length <= 1}
                                      onClick={() => {
                                        if (productForm.variants.length <= 1) return;
                                        const filtered = productForm.variants.filter((_, i) => i !== index);
                                        if (v.isDefault && filtered.length > 0 && filtered[0]) {
                                          filtered[0].isDefault = true;
                                        }
                                        setProductForm({ ...productForm, variants: filtered });
                                      }}
                                      title={productForm.variants.length <= 1 ? "At least one volume variant is required" : "Remove variant"}
                                      className={`p-1.5 rounded transition-colors ${productForm.variants.length <= 1
                                        ? "text-neutral-300 dark:text-neutral-700 cursor-not-allowed"
                                        : "text-neutral-500 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-500/10"
                                        }`}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Add Button & Footer info */}
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            const count = productForm.variants.length + 1;
                            const defaultVol = count === 2 ? 50 : count === 3 ? 30 : 200;
                            const baseRef = Number(productForm.variants[0]?.basePrice || 1500);
                            const approxBase = Math.round((baseRef * (defaultVol / 100)) / 10) * 10 || 800;
                            const approxSelling = Math.round((approxBase * 0.9) / 10) * 10 || 720;
                            const newVariant: ProductVariantItem = {
                              id: `var-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
                              sku: productForm.sku ? `${productForm.sku}-${defaultVol}` : `SKU-${defaultVol}`,
                              volume: defaultVol,
                              volumeMl: defaultVol,
                              basePrice: approxBase,
                              regularPrice: approxBase,
                              price: approxSelling,
                              stock: 10,
                              stockQuantity: 10,
                              warehouse: productForm.warehouse || "DXB-MAIN",
                              isDefault: false,
                            };
                            setProductForm({
                              ...productForm,
                              variants: [...productForm.variants, newVariant],
                            });
                          }}
                          className="px-3.5 py-1.5 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white font-medium text-xs rounded shadow flex items-center gap-1.5 transition-all"
                        >
                          <Plus size={13} />
                          <span>+ Add Volume Variant</span>
                        </button>
                        <span className="text-xs text-neutral-600 dark:text-neutral-400 font-mono">
                          {productForm.variants.length} variant{productForm.variants.length === 1 ? "" : "s"} configured · Total Stock:{" "}
                          <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {productForm.variants.reduce((sum, v) => sum + (Number(v.stock ?? v.stockQuantity) || 0), 0)} units
                          </strong>
                        </span>
                      </div>
                    </div>

                    {/* Scent Notes Pyramid */}
                    <div className="p-3 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded space-y-2">
                      <span className="text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1">
                        <Layers size={13} />
                        <span>Scent Notes (comma-separated, auto-linked to note pages)</span>
                      </span>
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 text-xs font-medium text-neutral-800 dark:text-neutral-200">Top Notes</label>
                        <input
                          type="text"
                          placeholder="e.g. Bergamot, Pink Pepper, Taif Rose"
                          value={productForm.topNotes || ""}
                          onChange={(e) => setProductForm({ ...productForm, topNotes: e.target.value })}
                          className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 text-xs font-medium text-neutral-800 dark:text-neutral-200">Heart Notes</label>
                        <input
                          type="text"
                          placeholder="e.g. Silver Frankincense, Jasmine, Cedarwood"
                          value={productForm.heartNotes || ""}
                          onChange={(e) => setProductForm({ ...productForm, heartNotes: e.target.value })}
                          className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 text-xs font-medium text-neutral-800 dark:text-neutral-200">Base Notes</label>
                        <input
                          type="text"
                          placeholder="e.g. Cambodian Oud, Ambergris, Sandalwood"
                          value={productForm.baseNotes || ""}
                          onChange={(e) => setProductForm({ ...productForm, baseNotes: e.target.value })}
                          className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>
                    </div>

                    <MultiImageUploadField
                      label="Product Bottle & Gallery Photography (Cloudinary)"
                      images={productForm.images && productForm.images.length > 0 ? productForm.images : (productForm.imageUrl ? [productForm.imageUrl] : [])}
                      onChange={(urls) => {
                        setProductForm({
                          ...productForm,
                          images: urls,
                          imageUrl: urls[0] || "",
                        });
                      }}
                      folder="muschio/products"
                      authHeaders={{ ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}) }}
                      hint="Upload multiple luxury photos (bottle, packaging box, lifestyle presentation). The first photo with ★ is the primary storefront cover."
                    />
                    <MediaLibraryPicker
                      images={productForm.images && productForm.images.length > 0 ? productForm.images : (productForm.imageUrl ? [productForm.imageUrl] : [])}
                      onChange={(urls) => setProductForm({ ...productForm, images: urls, imageUrl: urls[0] || "" })}
                      folder="muschio/products"
                      authHeaders={{ ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}) }}
                    />

                    {/* Google SERP SEO Meta Title & Meta Description */}
                    <div className="space-y-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-200 flex items-center gap-1.5">
                          <Globe size={13} className="text-emerald-600 dark:text-emerald-400" />
                          <span>Search Engine Optimization (SEO) & Google SERP</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const topNotesArr = productForm.topNotes
                              ? productForm.topNotes.split(",").map((s) => s.trim()).filter(Boolean)
                              : [];
                            setProductForm({
                              ...productForm,
                              metaTitle: generateProductMetaTitle(productForm.name || "Fragrance", productForm.brand || "Brand"),
                              metaDescription: generateProductMetaDescription(
                                productForm.name || "Fragrance",
                                productForm.brand || "Brand",
                                productForm.concentration,
                                topNotesArr
                              ),
                            });
                          }}
                          className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-medium"
                          title="Auto-generate SEO title and description based on current name, brand, concentration, and notes"
                        >
                          <Sparkles size={11} />
                          <span>Auto-Generate SEO Tags</span>
                        </button>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-neutral-700 dark:text-neutral-300 font-medium">Meta Title (Google)</label>
                          <span
                            className={`text-xs font-mono ${(productForm.metaTitle || "").length > 60 ? "text-amber-600 dark:text-amber-400 font-bold" : "text-neutral-500"
                              }`}
                          >
                            {(productForm.metaTitle || "").length}/60 chars
                          </span>
                        </div>
                        <input
                          type="text"
                          placeholder={generateProductMetaTitle(productForm.name || "Fragrance", productForm.brand || "Brand")}
                          value={productForm.metaTitle || ""}
                          onChange={(e) => setProductForm({ ...productForm, metaTitle: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded text-xs focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-neutral-700 dark:text-neutral-300 font-medium">Meta Description (Google)</label>
                          <span
                            className={`text-xs font-mono ${(productForm.metaDescription || "").length > 160 ? "text-amber-600 dark:text-amber-400 font-bold" : "text-neutral-500 dark:text-neutral-400"
                              }`}
                          >
                            {(productForm.metaDescription || "").length}/160 chars
                          </span>
                        </div>
                        <textarea
                          rows={2}
                          placeholder={generateProductMetaDescription(
                            productForm.name || "Fragrance",
                            productForm.brand || "Brand",
                            productForm.concentration
                          )}
                          value={productForm.metaDescription || ""}
                          onChange={(e) => setProductForm({ ...productForm, metaDescription: e.target.value })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded text-xs leading-relaxed focus:outline-none focus:border-black dark:focus:border-white"
                        />
                      </div>

                      {false && (
                      <>
                      <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded space-y-1 font-sans">
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                          <Globe size={11} />
                          <span>Google Search Preview</span>
                        </span>
                        <div className="text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-1 overflow-x-auto">
                          <span>https://muschio.luxury</span>
                          <span>›</span>
                          <span>en</span>
                          <span>›</span>
                          <span className="font-mono text-neutral-700 dark:text-neutral-300 truncate">
                            product › {slugify(`${productForm.brand || "brand"}-${productForm.name || "product"}`)}
                          </span>
                        </div>
                        <div className="text-sm text-blue-600 dark:text-[#8AB4F8] hover:underline font-medium line-clamp-1">
                          {productForm.metaTitle || generateProductMetaTitle(productForm.name || "Fragrance", productForm.brand || "Brand")}
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed line-clamp-2">
                          {productForm.metaDescription ||
                            generateProductMetaDescription(
                              productForm.name || "Fragrance",
                              productForm.brand || "Brand",
                              productForm.concentration
                            )}
                        </p>
                      </div>
                      </>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-neutral-200 dark:border-neutral-800">
                      <div>
                        <label className="block text-neutral-700 dark:text-neutral-300 mb-1 font-medium">Showroom & Boutique Testers (Units)</label>
                        <input
                          type="number"
                          min="0"
                          value={productForm.testerStock ?? 0}
                          onChange={(e) => setProductForm({ ...productForm, testerStock: Number(e.target.value) || 0 })}
                          className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-mono text-xs focus:outline-none focus:border-black dark:focus:border-white"
                          placeholder="2"
                        />
                      </div>
                      <div className="p-3 bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded flex flex-col justify-center text-xs">
                        <span className="text-neutral-500 dark:text-neutral-400 text-xs">Primary Warehouse Fulfillment:</span>
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          {productForm.variants[0]?.warehouse || "DXB-MAIN (Dubai Hub)"}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-3 border-t border-neutral-200 dark:border-neutral-800">
                    <button
                      type="button"
                      onClick={() => {
                        setShowProductModal(false);
                        setEditingProductId(null);
                      }}
                      disabled={isSavingProduct}
                      className="px-4 py-2 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveProduct}
                      disabled={isSavingProduct}
                      className="px-4 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white font-medium rounded flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-md shadow-black/10"
                    >
                      {isSavingProduct ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          <span>{editingProductId ? "Updating Product..." : "Saving Product..."}</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={14} />
                          <span>{editingProductId ? "Update Product" : "Save Product"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2. MEDIA LIBRARY */}
        {activeTab === "media" && (
          <MediaLibraryManager
            authHeaders={{ ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}) }}
          />
        )}

        {/* 3. COLLECTIONS & PREFERENCE CURATIONS */}
        {activeTab === "collections" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search collections by name or slug..."
                  value={collectionSearch}
                  onChange={(e) => setCollectionSearch(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs text-neutral-500">
                  {collections.length} total collections · Visibility &amp; order managed in Homepage Collections
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab("homepage-collections")}
                  className="px-3 py-2 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-800 dark:text-neutral-200 text-xs font-medium rounded flex items-center gap-1.5 transition-colors"
                >
                  <LayoutList size={14} />
                  <span>Manage Homepage Display</span>
                </button>
                <button
                  onClick={() => {
                    setCollectionToEdit(null);
                    setShowCollectionModal(true);
                  }}
                  className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Plus size={14} />
                  <span>Create Collection</span>
                </button>
              </div>
            </div>

            {/* Collections Grid */}
            {collections.length === 0 ? (
              <div className="border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg p-12 text-center bg-white dark:bg-neutral-950">
                <Sparkles size={36} className="mx-auto text-amber-500/60 mb-3" />
                <h3 className="text-sm font-medium text-neutral-900 dark:text-white mb-1">
                  No Curated Collections Yet
                </h3>
                <p className="text-xs text-neutral-500 max-w-sm mx-auto mb-4">
                  Create custom collections and order products according to your preference to showcase them directly on the storefront slider.
                </p>
                <button
                  onClick={() => {
                    setCollectionToEdit(null);
                    setShowCollectionModal(true);
                  }}
                  className="px-4 py-2 bg-black dark:bg-white dark:text-black text-white text-xs font-medium rounded hover:opacity-90 inline-flex items-center gap-1.5"
                >
                  <Plus size={14} />
                  <span>Create First Collection</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {collections
                  .filter((col) => {
                    if (!collectionSearch.trim()) return true;
                    const q = collectionSearch.toLowerCase();
                    return (
                      col.nameEn.toLowerCase().includes(q) ||
                      (col.nameAr && col.nameAr.toLowerCase().includes(q)) ||
                      col.slug.toLowerCase().includes(q)
                    );
                  })
                  .map((col) => {
                    // Resolve products for this collection in exact preferred order
                    const colProductIds = col.productIds || col.products?.map((p) => p.id) || [];
                    const resolvedProducts = colProductIds
                      .map((pId) => {
                        const fromCatalog = products.find((p) => p.id === pId || p.slug === pId);
                        const direct = col.products?.find((p) => p.id === pId || p.slug === pId);
                        if (direct) {
                          return {
                            id: direct.id,
                            slug: direct.slug,
                            nameEn: direct.nameEn || pId,
                            nameAr: direct.nameAr,
                            brand: direct.brand || "",
                            price: direct.price || 0,
                            image: direct.image || "/product-placeholder.svg",
                            concentration: direct.concentration,
                            isPublished:
                              fromCatalog ? fromCatalog.status === "PUBLISHED" : direct.isPublished !== false,
                          };
                        }
                        if (fromCatalog) {
                          return {
                            id: fromCatalog.id,
                            slug: fromCatalog.slug,
                            nameEn: fromCatalog.name,
                            nameAr: fromCatalog.nameAr,
                            brand: fromCatalog.brand,
                            price: fromCatalog.price,
                            image: fromCatalog.imageUrl || fromCatalog.images?.[0] || "/product-placeholder.svg",
                            concentration: fromCatalog.concentration,
                            isPublished: fromCatalog.status === "PUBLISHED",
                          };
                        }
                        return null;
                      })
                      .filter(Boolean) as Array<{
                        id: string;
                        slug: string;
                        nameEn: string;
                        nameAr?: string;
                        brand: string;
                        price: number | string;
                        image: string;
                        concentration?: string;
                        isPublished?: boolean;
                      }>;
                    const publishedCount = resolvedProducts.filter((p) => p.isPublished !== false).length;
                    const storefrontExclusion = !col.isFeatured
                      ? "Hidden on Storefront: Not Featured"
                      : publishedCount === 0
                        ? "Hidden on Storefront: Add >= 1 Published Fragrance"
                        : null;

                    return (
                      <div
                        key={col.id}
                        className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 rounded-lg overflow-hidden flex flex-col justify-between hover:border-neutral-400 dark:hover:border-neutral-700 transition-all shadow-sm"
                      >
                        <div>
                          {/* Card Banner / Hero */}
                          <div className="relative h-36 bg-gradient-to-r from-neutral-900 to-neutral-800 overflow-hidden flex items-center justify-center">
                            {col.heroImageUrl ? (
                              <img
                                src={col.heroImageUrl}
                                alt={col.nameEn}
                                className="w-full h-full object-cover opacity-80"
                              />
                            ) : (
                              <div className="text-center p-4">
                                <Sparkles size={24} className="mx-auto text-amber-400/50 mb-1" />
                                <span className="text-xs uppercase font-mono tracking-widest text-neutral-400">
                                  Muschio Curation
                                </span>
                              </div>
                            )}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

                            {/* Top Badges */}
                            <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                              <button
                                onClick={() => handleToggleFeaturedCollection(col)}
                                className={`px-2.5 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm backdrop-blur-md ${col.isFeatured
                                  ? "bg-amber-500/90 text-black hover:bg-amber-400"
                                  : "bg-black/60 text-neutral-300 hover:text-white hover:bg-black/80 border border-white/10"
                                  }`}
                                title="Click to toggle display on storefront slider"
                              >
                                <Sparkles size={11} className={col.isFeatured ? "fill-black" : ""} />
                                <span>{col.isFeatured ? "Featured on Slider" : "Standard"}</span>
                              </button>

                              <span className="px-2 py-0.5 rounded text-xs font-mono font-medium bg-black/60 text-white backdrop-blur-md border border-white/10">
                                {publishedCount}/{resolvedProducts.length} Live
                              </span>
                            </div>

                            {/* Title & Slug in Banner */}
                            <div className="absolute bottom-3 inset-x-3">
                              <h3 className="font-serif text-base text-white font-medium line-clamp-1">
                                {col.nameEn}
                              </h3>
                              {col.nameAr && (
                                <p className="text-xs text-amber-200/90 font-serif line-clamp-1" dir="rtl">
                                  {col.nameAr}
                                </p>
                              )}
                            </div>
                          </div>

                          {storefrontExclusion && (
                            <div className="px-4 py-1.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-900/50 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              {storefrontExclusion}
                            </div>
                          )}

                          {/* Body: Details & Preferred Product Order */}
                          <div className="p-4 space-y-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-neutral-500 dark:text-neutral-400 font-mono">/collections/{col.slug}</span>
                              <span className="text-xs text-neutral-400">
                                Priority Ordered
                              </span>
                            </div>

                            {col.descriptionEn && (
                              <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                                {col.descriptionEn}
                              </p>
                            )}

                            {/* Ordered Product Previews */}
                            <div className="pt-2 border-t border-neutral-100 dark:border-neutral-900">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs uppercase font-mono tracking-wider text-neutral-500 dark:text-neutral-400">
                                  Admin Slide Sequence
                                </span>
                                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                                  Exact Preference
                                </span>
                              </div>

                              {resolvedProducts.length === 0 ? (
                                <p className="text-xs text-neutral-400 italic py-2">
                                  No products added yet. Click edit to curate fragrances.
                                </p>
                              ) : (
                                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                                  {resolvedProducts.slice(0, 6).map((p, idx) => (
                                    <div
                                      key={p.id}
                                      className="flex items-center gap-2 p-1.5 rounded bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-100 dark:border-neutral-800 text-xs"
                                    >
                                      <span className="w-5 h-5 rounded-full bg-black text-white dark:bg-white dark:text-black flex items-center justify-center font-mono font-bold text-xs shrink-0">
                                        {idx + 1}
                                      </span>
                                      <div className="w-7 h-7 rounded bg-white dark:bg-neutral-800 overflow-hidden shrink-0 border border-neutral-200 dark:border-neutral-700">
                                        <img
                                          src={p.image}
                                          alt={p.nameEn}
                                          className="w-full h-full object-cover"
                                        />
                                      </div>
                                      <div className="min-w-0 flex-1">
                                        <p className="font-medium text-neutral-900 dark:text-white truncate text-xs">
                                          {p.nameEn}
                                        </p>
                                        <p className="text-xs text-neutral-500 dark:text-neutral-400 truncate">
                                          {p.brand} {p.concentration ? `· ${p.concentration}` : ""}
                                        </p>
                                      </div>
                                    </div>
                                  ))}
                                  {resolvedProducts.length > 6 && (
                                    <div className="text-xs text-center text-neutral-500 py-1 font-mono">
                                      +{resolvedProducts.length - 6} more fragrances in sequence
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Card Footer Actions */}
                        <div className="p-3 border-t border-neutral-100 dark:border-neutral-900 bg-neutral-50/50 dark:bg-neutral-950/50 flex items-center justify-between gap-2">
                          <button
                            onClick={() => {
                              setCollectionToEdit(col);
                              setShowCollectionModal(true);
                            }}
                            className="px-3 py-1.5 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors"
                          >
                            <Edit3 size={12} />
                            <span>Edit & Order</span>
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleToggleFeaturedCollection(col)}
                              title={col.isFeatured ? "Unfeature from storefront slider" : "Feature on storefront slider"}
                              className={`p-1.5 rounded transition-colors ${col.isFeatured
                                ? "text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                : "text-neutral-400 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-900"
                                }`}
                            >
                              <Sparkles size={14} className={col.isFeatured ? "fill-current" : ""} />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteCollection(col.id, col.nameEn)}
                              title="Delete collection"
                              className="p-1.5 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}

        {/* 2.3. TAGS MANAGEMENT */}
        {activeTab === "tags" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search tags by name, slug or description..."
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600 shadow-sm"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-neutral-500">
                  {tags.filter((t) => t.isFeatured).length} of {tags.length} featured on storefront
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTag(null);
                    setShowTagModal(true);
                  }}
                  className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Plus size={14} />
                  <span>Create Tag</span>
                </button>
              </div>
            </div>

            {/* MOBILE TAGS CARDS (hidden on md+, visible on mobile) */}
            <div className="block md:hidden space-y-3">
              {tags.filter((t) => {
                if (!tagSearch.trim()) return true;
                const q = tagSearch.toLowerCase();
                return (
                  t.nameEn.toLowerCase().includes(q) ||
                  (t.nameAr && t.nameAr.toLowerCase().includes(q)) ||
                  t.slug.toLowerCase().includes(q) ||
                  (t.description && t.description.toLowerCase().includes(q))
                );
              }).length === 0 ? (
                <div className="p-8 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-500">
                  No tags found matching your search. Click "Create Tag" to add one.
                </div>
              ) : (
                tags
                  .filter((t) => {
                    if (!tagSearch.trim()) return true;
                    const q = tagSearch.toLowerCase();
                    return (
                      t.nameEn.toLowerCase().includes(q) ||
                      (t.nameAr && t.nameAr.toLowerCase().includes(q)) ||
                      t.slug.toLowerCase().includes(q) ||
                      (t.description && t.description.toLowerCase().includes(q))
                    );
                  })
                  .map((t) => {
                    const prodCount =
                      t.productCount ??
                      (t._count?.products ??
                        products.filter(
                          (p) =>
                            (p.tags || []).some((pt) => pt.id === t.id || pt.slug === t.slug) ||
                            (p.tagIds || []).includes(t.id)
                        ).length);
                    return (
                      <div
                        key={t.id}
                        className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                              style={{ backgroundColor: t.colorHex || "#D4AF37" }}
                            />
                            <div>
                              <span className="font-semibold text-xs text-neutral-900 dark:text-white block">{t.nameEn}</span>
                              {t.nameAr && (
                                <span className="text-neutral-500 dark:text-neutral-400 text-xs block" dir="rtl">
                                  {t.nameAr}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className={`px-2.5 py-0.5 text-xs font-semibold rounded shrink-0 ${t.isFeatured
                              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                              : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700"
                              }`}
                          >
                            {t.isFeatured ? "Featured" : "Standard"}
                          </span>
                        </div>

                        {t.description && (
                          <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-2">
                            {t.description}
                          </p>
                        )}

                        <div className="flex items-center justify-between text-xs font-mono text-neutral-500 pt-2 border-t border-neutral-100 dark:border-neutral-900">
                          <span>
                            Slug: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{t.slug}</span>
                          </span>
                          <span>{prodCount} {prodCount === 1 ? "product" : "products"}</span>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1 border-t border-neutral-100 dark:border-neutral-900">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTag(t);
                              setShowTagModal(true);
                            }}
                            className="px-2.5 py-1.5 rounded bg-black dark:bg-white text-white dark:text-black font-semibold text-xs flex items-center gap-1 shadow-sm"
                          >
                            <Edit3 size={12} />
                            <span>Edit</span>
                          </button>
                          <a
                            href={`/en/shop?tag=${t.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white"
                            title="View on Storefront"
                          >
                            <ExternalLink size={13} />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDeleteTag(t.id, t.nameEn)}
                            className="p-1.5 rounded border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Delete Tag"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            {/* DESKTOP & LAPTOP TAGS TABLE (hidden on mobile, visible md+) */}
            <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto rounded-lg shadow-sm">
              <table className="w-full text-start text-xs font-sans min-w-[800px]">
                <thead className="bg-neutral-50 dark:bg-neutral-900/80 text-neutral-700 dark:text-neutral-200 font-semibold uppercase tracking-wider text-xs border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="py-3.5 px-4 text-start">Tag Name (EN / AR)</th>
                    <th className="py-3.5 px-4 text-start">Color Badge</th>
                    <th className="py-3.5 px-4 text-start">Slug & URL</th>
                    <th className="py-3.5 px-4 text-start">Storefront Display</th>
                    <th className="py-3.5 px-4 text-start">Associated Products</th>
                    <th className="py-3.5 px-4 text-end">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {tags.filter((t) => {
                    if (!tagSearch.trim()) return true;
                    const q = tagSearch.toLowerCase();
                    return (
                      t.nameEn.toLowerCase().includes(q) ||
                      (t.nameAr && t.nameAr.toLowerCase().includes(q)) ||
                      t.slug.toLowerCase().includes(q) ||
                      (t.description && t.description.toLowerCase().includes(q))
                    );
                  }).length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-neutral-500 font-sans">
                        No tags found matching your search. Click "Create Tag" to add one.
                      </td>
                    </tr>
                  ) : (
                    tags
                      .filter((t) => {
                        if (!tagSearch.trim()) return true;
                        const q = tagSearch.toLowerCase();
                        return (
                          t.nameEn.toLowerCase().includes(q) ||
                          (t.nameAr && t.nameAr.toLowerCase().includes(q)) ||
                          t.slug.toLowerCase().includes(q) ||
                          (t.description && t.description.toLowerCase().includes(q))
                        );
                      })
                      .map((t) => (
                        <tr key={t.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              {t.colorHex && (
                                <span
                                  className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                                  style={{ backgroundColor: t.colorHex }}
                                />
                              )}
                              <div>
                                <span className="font-semibold text-neutral-900 dark:text-white block">{t.nameEn}</span>
                                {t.nameAr && (
                                  <span className="text-neutral-500 dark:text-neutral-400 text-xs block" dir="rtl">
                                    {t.nameAr}
                                  </span>
                                )}
                                {t.description && (
                                  <span className="text-xs text-neutral-500 dark:text-neutral-400 block max-w-xs truncate mt-0.5">
                                    {t.description}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-neutral-200 dark:border-neutral-800 bg-neutral-100 dark:bg-neutral-900">
                              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.colorHex || "#D4AF37" }} />
                              <span className="text-neutral-700 dark:text-neutral-300">{t.colorHex || "#D4AF37"}</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <span className="text-neutral-500">/shop?tag=</span>
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{t.slug}</span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2.5 py-0.5 text-xs font-semibold rounded ${t.isFeatured
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                                : "bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400 border border-neutral-200 dark:border-neutral-700"
                                }`}
                            >
                              {t.isFeatured ? "Featured Filter" : "Standard Tag"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs">
                            <span className="text-neutral-800 dark:text-neutral-200 font-semibold">
                              {t.productCount ?? (t._count?.products ?? products.filter((p) => (p.tags || []).some((pt) => pt.id === t.id || pt.slug === t.slug) || (p.tagIds || []).includes(t.id)).length)}
                            </span>{" "}
                            <span className="text-neutral-400">products</span>
                          </td>
                          <td className="py-3.5 px-4 text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingTag(t);
                                  setShowTagModal(true);
                                }}
                                className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                                title="Edit Tag"
                              >
                                <Edit3 size={14} />
                              </button>
                              <a
                                href={`/en/shop?tag=${t.slug}`}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                                title="View on Storefront"
                              >
                                <ExternalLink size={14} />
                              </a>
                              <button
                                type="button"
                                onClick={() => handleDeleteTag(t.id, t.nameEn)}
                                className="p-1.5 text-neutral-400 hover:text-rose-600 dark:hover:text-rose-400 rounded hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                                title="Delete Tag"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 2.4. SCENT PROFILES MANAGEMENT */}
        {activeTab === "scent-profiles" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search scent profiles..."
                  value={scentProfileSearch}
                  onChange={(e) => setScentProfileSearch(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600 shadow-sm"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-neutral-500">
                  {scentProfiles.length} Olfactory Profiles ·{" "}
                  {
                    scentProfiles.filter(
                      (p) =>
                        Boolean(p.descriptionEn?.trim()) &&
                        Boolean(p.descriptionAr?.trim()) &&
                        Boolean(p.nameAr?.trim()) &&
                        p.nameAr.trim() !== p.nameEn.trim() &&
                        Boolean(p.imageUrl)
                    ).length
                  }{" "}
                  complete
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setScentProfileToEdit(null);
                    setShowScentProfileModal(true);
                  }}
                  className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Plus size={14} />
                  <span>Create Scent Profile</span>
                </button>
              </div>
            </div>

            {/* Scent Profiles Luxury Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...scentProfiles]
                .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
                .filter((p) => {
                  if (!scentProfileSearch.trim()) return true;
                  const q = scentProfileSearch.toLowerCase();
                  return (
                    p.nameEn.toLowerCase().includes(q) ||
                    (p.nameAr && p.nameAr.toLowerCase().includes(q)) ||
                    p.slug.toLowerCase().includes(q) ||
                    (p.descriptionEn && p.descriptionEn.toLowerCase().includes(q))
                  );
                })
                .map((p, idx, arr) => {
                  const missingFields: string[] = [];
                  if (!p.descriptionEn?.trim()) missingFields.push("EN desc");
                  if (!p.descriptionAr?.trim()) missingFields.push("AR desc");
                  if (!p.nameAr?.trim() || p.nameAr.trim() === p.nameEn.trim()) missingFields.push("AR name");
                  if (!p.imageUrl) missingFields.push("image");
                  return (
                  <div
                    key={p.id}
                    className={`p-4 bg-white dark:bg-neutral-950 border rounded-xl shadow-sm space-y-3 relative overflow-hidden transition-opacity flex flex-col ${
                      p.isFeatured !== false
                        ? "border-neutral-200 dark:border-neutral-800"
                        : "border-dashed border-neutral-300 dark:border-neutral-700 opacity-75"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-16 h-16 rounded-full border border-neutral-200 dark:border-neutral-800 overflow-hidden shrink-0 bg-neutral-100 dark:bg-neutral-900 relative ring-1 ring-neutral-200/80 dark:ring-neutral-800">
                        {p.imageUrl ? (
                          <img src={p.imageUrl} alt={p.nameEn} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Compass size={22} className="text-neutral-400" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/10 dark:ring-white/20"
                              style={{ backgroundColor: p.colorHex || "#78350f" }}
                              title={p.colorHex || "#78350f"}
                            />
                            <h4 className="font-semibold text-sm text-neutral-900 dark:text-white truncate">
                              {p.nameEn}
                            </h4>
                          </div>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 shrink-0">
                            {p.productCount ?? 0} fragrances
                          </span>
                        </div>
                        <div className="text-neutral-500 dark:text-neutral-400 text-xs truncate mt-0.5" dir="rtl">
                          {p.nameAr}
                        </div>
                        <div className="text-[11px] font-mono text-neutral-400 truncate mt-0.5">
                          /scent-profile/{p.slug}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 flex-1 text-xs">
                      {p.descriptionEn?.trim() ? (
                        <p className="text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-2">
                          {p.descriptionEn}
                        </p>
                      ) : (
                        <p className="text-amber-700 dark:text-amber-400 italic">
                          No English description yet.
                        </p>
                      )}
                      {p.descriptionAr?.trim() ? (
                        <p
                          dir="rtl"
                          className="text-neutral-500 dark:text-neutral-400 leading-relaxed line-clamp-2 text-start"
                        >
                          {p.descriptionAr}
                        </p>
                      ) : (
                        <p className="text-amber-700 dark:text-amber-400 italic">
                          No Arabic description yet.
                        </p>
                      )}
                      {missingFields.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {missingFields.map((label) => (
                            <span
                              key={label}
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60"
                            >
                              Missing {label}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-900">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] text-neutral-400 font-mono mr-1">
                          #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleMoveScentProfile(p.id, "up")}
                          disabled={idx === 0 || Boolean(scentProfileSearch.trim())}
                          aria-label={`Move ${p.nameEn} earlier`}
                          title="Move earlier"
                          className="grid h-7 w-7 place-items-center rounded border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-30"
                        >
                          <ChevronUp size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMoveScentProfile(p.id, "down")}
                          disabled={idx === arr.length - 1 || Boolean(scentProfileSearch.trim())}
                          aria-label={`Move ${p.nameEn} later`}
                          title="Move later"
                          className="grid h-7 w-7 place-items-center rounded border border-neutral-200 dark:border-neutral-800 text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-900 disabled:opacity-30"
                        >
                          <ChevronDown size={13} />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={p.isFeatured !== false}
                          onClick={() => void handleToggleScentProfileVisibility(p)}
                          title={p.isFeatured !== false ? "Hide from homepage" : "Show on homepage"}
                          className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors ${
                            p.isFeatured !== false
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : "border-neutral-300 bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                          }`}
                        >
                          {p.isFeatured !== false ? <Eye size={11} /> : <EyeOff size={11} />}
                          <span>{p.isFeatured !== false ? "Shown" : "Hidden"}</span>
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setScentProfileToEdit(p);
                            setShowScentProfileModal(true);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 transition-colors"
                        >
                          Edit
                        </button>
                        <a
                          href={`/en/scent-profile/${p.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 text-neutral-400 hover:text-black dark:hover:text-white rounded transition-colors"
                          title="View on Storefront"
                        >
                          <ExternalLink size={13} />
                        </a>
                        <button
                          type="button"
                          onClick={() => promptDeleteScentProfile(p.id, p.nameEn)}
                          className="p-1.5 text-neutral-400 hover:text-rose-600 rounded transition-colors"
                          title="Delete Scent Profile"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* 2.4. SCENT FAMILIES */}
        {activeTab === "scent-families" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search scent families..."
                  value={scentFamilySearch}
                  onChange={(e) => setScentFamilySearch(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600 shadow-sm"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-neutral-500">
                  {scentFamilies.length} Scent Families · {scentFamilies.filter((f) => Boolean(f.imageUrl)).length} with image
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setScentFamilyToEdit(null);
                    setShowScentFamilyModal(true);
                  }}
                  className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Plus size={14} />
                  <span>Add Scent Family</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {scentFamilies
                .filter((f) => {
                  if (!scentFamilySearch.trim()) return true;
                  const q = scentFamilySearch.toLowerCase();
                  return (
                    f.nameEn.toLowerCase().includes(q) ||
                    (f.nameAr && f.nameAr.toLowerCase().includes(q)) ||
                    f.slug.toLowerCase().includes(q)
                  );
                })
                .map((f) => {
                  const parent = f.parentId ? scentFamilies.find((item) => item.id === f.parentId) : null;
                  return (
                    <div
                      key={f.id}
                      className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-sm space-y-3 flex flex-col"
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-16 h-16 rounded-lg border border-neutral-200 dark:border-neutral-800 overflow-hidden shrink-0 bg-neutral-100 dark:bg-neutral-900 flex items-center justify-center">
                          {f.imageUrl ? (
                            <img src={f.imageUrl} alt={f.nameEn} className="w-full h-full object-cover" />
                          ) : (
                            <Layers size={20} className="text-neutral-400" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-semibold text-sm text-neutral-900 dark:text-white truncate">{f.nameEn}</h4>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/50 shrink-0">
                              {f._count?.products ?? 0} products
                            </span>
                          </div>
                          <div className="text-neutral-500 dark:text-neutral-400 text-xs truncate mt-0.5" dir="rtl">
                            {f.nameAr}
                          </div>
                          <div className="text-[11px] font-mono text-neutral-400 truncate mt-0.5">
                            {f.slug}{parent ? ` · Child of ${parent.nameEn}` : ""}
                          </div>
                        </div>
                      </div>

                      <p className="text-xs text-neutral-600 dark:text-neutral-300 line-clamp-2 flex-1">
                        {f.descriptionEn || (f.imageUrl ? "Cloudinary image configured." : "No image uploaded yet.")}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-900">
                        <span className={`text-[11px] font-medium ${f.imageUrl ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400"}`}>
                          {f.imageUrl ? "Cloudinary image set" : "Missing image"}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setScentFamilyToEdit(f);
                              setShowScentFamilyModal(true);
                            }}
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-800 dark:text-neutral-200 transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => promptDeleteScentFamily(f.id, f.nameEn)}
                            className="p-1.5 text-neutral-400 hover:text-rose-600 rounded transition-colors"
                            title="Delete Scent Family"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
            {scentFamilies.length === 0 && (
              <div className="p-8 text-center text-xs text-neutral-500 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl">
                No scent families found yet. Click "Add Scent Family" to create one and upload its Cloudinary image.
              </div>
            )}
          </div>
        )}

        {/* 2.5. BRANDS */}
        {activeTab === "brands" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search by brand name or country..."
                  value={brandSearch}
                  onChange={(e) => setBrandSearch(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600"
                />
              </div>

              <button
                onClick={() => {
                  setBrandToEdit(null);
                  setShowBrandModal(true);
                }}
                className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-md shadow-amber-950/40"
              >
                <Plus size={14} />
                <span>Add Brand</span>
              </button>
            </div>

            {/* MOBILE BRANDS CARDS (< md) */}
            <div className="space-y-3 md:hidden">
              {filteredBrands.length === 0 ? (
                <div className="p-8 text-center text-neutral-500 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  No brands matching your search criteria.
                </div>
              ) : (
                filteredBrands.map((b) => (
                  <div
                    key={b.id}
                    className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0 flex items-center justify-center p-1">
                        {b.logoUrl || b.heroImageUrl ? (
                          <img src={b.logoUrl || b.heroImageUrl} alt={b.name} className="w-full h-full object-contain" />
                        ) : (
                          <span className="font-serif text-amber-500 font-bold text-base">{b.name.charAt(0)}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-sm text-neutral-900 dark:text-white truncate block">
                            {b.name}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 text-xs font-bold rounded ${b.type === "NICHE"
                              ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                              : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30"
                              }`}
                          >
                            {b.type === "NICHE" ? "Niche" : "Designer"}
                          </span>
                        </div>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400 block mt-0.5">
                          {b.countryEn || "Prestige House"} • Est. {b.year}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-900 text-xs">
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        {products.filter((p) => p.brand.toLowerCase() === b.name.toLowerCase()).length} products cataloged
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setBrandToEdit(b);
                            setShowBrandModal(true);
                          }}
                          className="px-2.5 py-1.5 rounded bg-black dark:bg-white text-white dark:text-black font-semibold text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Edit3 size={12} />
                          <span>Edit</span>
                        </button>
                        <a
                          href={`/en/brands/${b.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white"
                          title="View Live Page"
                        >
                          <ExternalLink size={13} />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteBrand(b.id, b.name)}
                          className="p-1.5 rounded border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Delete Brand"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* DESKTOP & LAPTOP BRANDS TABLE (hidden on mobile, visible md+) */}
            <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto rounded-lg shadow-sm">
              <table className="w-full text-start text-xs font-sans">
                <thead className="bg-neutral-50 dark:bg-neutral-900/80 text-neutral-700 dark:text-neutral-200 font-semibold uppercase tracking-wider text-[11px] border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="py-3 px-4 text-start whitespace-nowrap">Brand Name</th>
                    <th className="py-3 px-3 text-start whitespace-nowrap">URL Slug</th>
                    <th className="py-3 px-3 text-start whitespace-nowrap">Category</th>
                    <th className="py-3 px-3 text-start whitespace-nowrap">Country & Year</th>
                    <th className="py-3 px-3 text-start whitespace-nowrap">Products</th>
                    <th className="py-3 px-3 text-start">Description</th>
                    <th className="py-3 px-4 text-end whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredBrands.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-500 font-sans">
                        No brands found in the catalog. Click "Add Brand" above to register a prestige house.
                      </td>
                    </tr>
                  ) : (
                    filteredBrands.map((b) => (
                      <tr key={b.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0 flex items-center justify-center p-1">
                              {b.logoUrl || b.heroImageUrl ? (
                                <img
                                  src={b.logoUrl || b.heroImageUrl}
                                  alt={b.name}
                                  className="w-full h-full object-contain"
                                />
                              ) : (
                                <span className="font-serif text-amber-500 font-bold text-sm">
                                  {b.name.charAt(0)}
                                </span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <span className="font-semibold text-neutral-900 dark:text-white block text-sm">{b.name}</span>
                              <span className="text-neutral-500 dark:text-neutral-400 text-xs">{b.countryEn || "Prestige House"}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs whitespace-nowrap">
                          <div className="flex items-center text-neutral-500 dark:text-neutral-400">
                            <span className="text-neutral-400">/brands/</span>
                            <span className="text-amber-600 dark:text-amber-400 font-medium">{b.slug}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 text-[11px] font-semibold rounded-full ${b.type === "NICHE"
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                              : "bg-blue-500/10 text-blue-700 dark:text-blue-400 border border-blue-500/30"
                              }`}
                          >
                            {b.type === "NICHE" ? "Niche" : "Designer"}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="text-neutral-900 dark:text-neutral-100 block text-xs">{b.countryEn}</span>
                          <span className="text-neutral-500 dark:text-neutral-400 text-xs">Est. {b.year}</span>
                        </td>
                        <td className="py-3 px-3 font-mono text-xs whitespace-nowrap">
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {products.filter((p) => p.brand.toLowerCase() === b.name.toLowerCase()).length} products
                          </span>
                        </td>
                        <td className="py-3 px-3 text-neutral-600 dark:text-neutral-300 max-w-[200px] truncate text-xs" title={b.storyEn || undefined}>
                          {b.storyEn || "Brand description available."}
                        </td>
                        <td className="py-3 px-4 text-end whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setBrandToEdit(b);
                                setShowBrandModal(true);
                              }}
                              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="Edit Brand"
                            >
                              <Edit3 size={14} />
                            </button>
                            <a
                              href={`/en/brands/${b.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="View Brand Page"
                            >
                              <ExternalLink size={14} />
                            </a>
                            <button
                              onClick={() => handleDeleteBrand(b.id, b.name)}
                              className="p-1.5 text-neutral-500 hover:text-rose-500 rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="Delete Brand"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 7.5 VIP CONCIERGE & CLIENT ENQUIRIES */}
        {activeTab === "enquiries" && (() => {
          const filteredEnquiries = enquiries.filter((e) => {
            if (enquiryStatusFilter !== "ALL" && e.status !== enquiryStatusFilter) return false;
            if (enquirySearch.trim()) {
              const q = enquirySearch.toLowerCase();
              return (
                e.name.toLowerCase().includes(q) ||
                e.email.toLowerCase().includes(q) ||
                (e.subject && e.subject.toLowerCase().includes(q)) ||
                (e.fragranceInterest && e.fragranceInterest.toLowerCase().includes(q))
              );
            }
            return true;
          });

          return (
            <div className="space-y-6">
              {enquiryLoadError && (
                <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium">Messages are unavailable</p>
                    <p className="mt-1 text-xs leading-relaxed">{enquiryLoadError}</p>
                  </div>
                </div>
              )}

              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-mono">Total Requests</span>
                  <div className="font-serif text-2xl font-light text-neutral-900 dark:text-white mt-1">
                    {enquiries.length}
                  </div>
                </div>
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-mono">New Pending</span>
                  <div className="font-serif text-2xl font-light text-amber-500 mt-1">
                    {enquiries.filter((e) => e.status === "NEW").length}
                  </div>
                </div>
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-mono">In Progress</span>
                  <div className="font-serif text-2xl font-light text-blue-500 mt-1">
                    {enquiries.filter((e) => e.status === "IN_PROGRESS").length}
                  </div>
                </div>
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 dark:text-neutral-400 font-mono">Resolved</span>
                  <div className="font-serif text-2xl font-light text-emerald-500 mt-1">
                    {enquiries.filter((e) => e.status === "RESOLVED").length}
                  </div>
                </div>
              </div>

              {/* Filter and Search Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
                  {["ALL", "NEW", "IN_PROGRESS", "RESOLVED", "ARCHIVED"].map((st) => {
                    const count = st === "ALL" ? enquiries.length : enquiries.filter((e) => e.status === st).length;
                    return (
                      <button
                        key={st}
                        onClick={() => setEnquiryStatusFilter(st)}
                        className={`px-3 py-1.5 text-xs rounded-md border transition-colors font-mono ${enquiryStatusFilter === st
                          ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white font-medium"
                          : "bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                          }`}
                      >
                        {st === "ALL" ? `All Requests (${count})` : `${st.replace("_", " ")} (${count})`}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  placeholder="Search by client, scent, email..."
                  value={enquirySearch}
                  onChange={(e) => setEnquirySearch(e.target.value)}
                  className="w-full sm:w-72 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white px-3 py-1.5 rounded focus:outline-none"
                />
              </div>

              {/* Enquiries List */}
              <div className="space-y-3">
                {filteredEnquiries.map((enq) => {
                  const id = enq.enquiryId || enq.aggregateId || enq.id;
                  const cleanPhone = enq.phone ? enq.phone.replace(/[^0-9]/g, "") : "";
                  return (
                    <div
                      key={id}
                      className="p-5 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-900">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-sm text-neutral-900 dark:text-white">{enq.name}</span>
                            <span
                              className={`text-xs font-mono px-2.5 py-0.5 rounded font-bold ${enq.status === "NEW"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                : enq.status === "IN_PROGRESS"
                                  ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                                  : enq.status === "RESOLVED"
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                    : "bg-neutral-100 text-neutral-800 dark:bg-neutral-900 dark:text-neutral-400"
                                }`}
                            >
                              {enq.status}
                            </span>
                          </div>
                          <div className="text-xs text-neutral-500 font-mono">
                            {enq.email} {enq.phone && `• ${enq.phone}`}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={enq.status}
                            onChange={(e) => updateEnquiryStatus(id, e.target.value as any)}
                            className="bg-neutral-50 dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs px-2.5 py-1.5 rounded focus:outline-none"
                          >
                            <option value="NEW">NEW</option>
                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                            <option value="RESOLVED">RESOLVED</option>
                            <option value="ARCHIVED">ARCHIVED</option>
                          </select>

                          {cleanPhone && (
                            <a
                              href={`https://wa.me/${cleanPhone}?text=${encodeURIComponent(`Hello ${enq.name}, thank you for contacting Muschio Haute Parfumerie Concierge.`)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-xs rounded flex items-center gap-1.5 transition-colors"
                            >
                              <MessageSquare size={13} />
                              <span>WhatsApp</span>
                            </a>
                          )}

                          <a
                            href={`mailto:${enq.email}?subject=${encodeURIComponent(`Muschio Concierge: ${enq.subject || "VIP Fragrance Consultation"}`)}`}
                            className="px-3 py-1.5 border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-900 text-neutral-700 dark:text-neutral-300 text-xs rounded flex items-center gap-1.5 transition-colors"
                          >
                            <Send size={13} />
                            <span>Email</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => promptDeleteEnquiry(enq)}
                            className="p-1.5 border border-neutral-300 dark:border-neutral-700 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-neutral-500 hover:text-rose-600 rounded transition-colors"
                            title="Delete Enquiry"
                            aria-label="Delete Enquiry"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      {enq.fragranceInterest && (
                        <div className="text-xs">
                          <span className="text-neutral-500 dark:text-neutral-400 font-mono text-xs uppercase tracking-wider block">
                            Fragrance / Maison of Interest:
                          </span>
                          <span className="font-serif text-sm text-neutral-900 dark:text-white mt-0.5 block">
                            {enq.fragranceInterest}
                          </span>
                        </div>
                      )}

                      <div className="bg-neutral-50 dark:bg-neutral-900 p-3.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs text-neutral-700 dark:text-neutral-300 leading-relaxed">
                        <strong className="block text-neutral-900 dark:text-white mb-1 font-sans">{enq.subject || "Message"}:</strong>
                        {enq.message}
                      </div>

                      <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400 font-mono pt-1">
                        <span>ID: {id}</span>
                        <span>
                          {enq.createdAt
                            ? new Date(enq.createdAt).toLocaleString([], {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                            : "Recent"}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {filteredEnquiries.length === 0 && (
                  <div className="p-12 text-center text-neutral-500 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                    <MessageSquare size={32} className="mx-auto mb-2 opacity-40" />
                    <div className="font-serif text-lg text-neutral-800 dark:text-neutral-200">
                      {enquiries.length === 0 ? "No VIP Enquiries Yet" : "No Matching Inquiries Found"}
                    </div>
                    <div className="text-xs text-neutral-500 max-w-sm mx-auto mt-1">
                      {enquiries.length === 0
                        ? "When customers submit bespoke fragrance consultations on the storefront, they appear here live with instant alerts."
                        : "Try adjusting your search keywords or switching status filters above."}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* 2c. HUMAN SUPPORT CHAT */}
        {activeTab === "support" && authSession?.token && (
          <SupportInboxTab
            token={authSession.token}
            onUnreadCountChange={setSupportUnreadCount}
            onToast={(type, title, message) => addToast(type, title, message)}
            onOpenOrder={(orderNumber) => {
              const match = orders.find((o) => o.number === orderNumber || o.orderNumber === orderNumber);
              setSelectedOrderForDetail(match || { id: orderNumber, orderNumber });
              setShowOrderDetailModal(true);
            }}
          />
        )}

        {/* 2d. TRANSACTIONAL EMAIL OUTBOX & DELIVERY AUDIT */}
        {activeTab === "notifications" && authSession?.token && (
          <NotificationsOutboxTab
            token={authSession.token}
            onToast={(type, title, message) => addToast(type, title, message)}
          />
        )}
        {activeTab === "notes" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="relative flex-1 max-w-sm">
                <Search size={14} className="absolute inset-y-0 start-3 my-auto text-neutral-500" />
                <input
                  type="text"
                  placeholder="Search by note name, Arabic title, or family..."
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white ps-9 pe-3 py-2 rounded focus:outline-none focus:border-neutral-400 dark:border-neutral-600"
                />
              </div>

              <div className="flex items-center gap-3">
                <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">
                  {notes.length} notes
                </span>
                <button
                  onClick={() => {
                    setNoteToEdit(null);
                    setShowNoteModal(true);
                  }}
                  className="px-3.5 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded flex items-center gap-1.5 transition-colors shadow-md shadow-purple-950/40"
                >
                  <Plus size={14} />
                  <span>Add Note</span>
                </button>
              </div>
            </div>

            {/* MOBILE NOTES CARDS (< md) */}
            <div className="space-y-3 md:hidden">
              {filteredNotes.length === 0 ? (
                <div className="p-8 text-center text-neutral-500 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  No scent notes matching your search criteria.
                </div>
              ) : (
                filteredNotes.map((n) => (
                  <div
                    key={n.id}
                    className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-3"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0 flex items-center justify-center">
                        {n.heroImageUrl || n.thumbnailUrl ? (
                          <img src={n.heroImageUrl || n.thumbnailUrl} alt={n.nameEn} className="w-full h-full object-cover" />
                        ) : (
                          <span className="font-serif text-purple-500 font-bold text-base">{n.nameEn.charAt(0)}</span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-sm text-neutral-900 dark:text-white truncate block">
                            {n.nameEn}
                          </span>
                          <span className="px-2 py-0.5 bg-purple-500/10 text-purple-600 dark:text-purple-300 border border-purple-500/30 text-xs font-bold rounded">
                            {n.family}
                          </span>
                        </div>
                        {n.nameAr && (
                          <span className="text-neutral-500 text-xs block truncate mt-0.5" dir="rtl">
                            {n.nameAr}
                          </span>
                        )}
                        <span className="text-xs text-neutral-500 dark:text-neutral-400 block mt-0.5">
                          Origin: {n.originEn || "Middle East"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-900 text-xs">
                      <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                        {n.perfumesCount} products featured
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNoteToEdit(n);
                            setShowNoteModal(true);
                          }}
                          className="px-2.5 py-1.5 rounded bg-black dark:bg-white text-white dark:text-black font-semibold text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Edit3 size={12} />
                          <span>Edit</span>
                        </button>
                        <a
                          href={`/en/notes/${n.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded border border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300 hover:text-black dark:hover:text-white"
                          title="View Note Page"
                        >
                          <ExternalLink size={13} />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(n.id, n.nameEn)}
                          className="p-1.5 rounded border border-rose-200 dark:border-rose-900/40 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Delete Note"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* DESKTOP & LAPTOP NOTES TABLE (hidden on mobile, visible md+) */}
            <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto rounded-lg shadow-sm">
              <table className="w-full text-start text-xs font-sans min-w-[920px]">
                <thead className="bg-neutral-50 dark:bg-neutral-900/80 text-neutral-700 dark:text-neutral-200 font-semibold uppercase tracking-wider text-xs border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="py-3.5 px-4 text-start min-w-[220px]">Note Name (EN / AR)</th>
                    <th className="py-3.5 px-4 text-start min-w-[150px]">URL Slug</th>
                    <th className="py-3.5 px-4 text-start min-w-[120px]">Family</th>
                    <th className="py-3.5 px-4 text-start min-w-[130px]">Origin</th>
                    <th className="py-3.5 px-4 text-start min-w-[110px]">Products</th>
                    <th className="py-3.5 px-4 text-start min-w-[190px]">Description</th>
                    <th className="py-3.5 px-4 text-end min-w-[100px]">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredNotes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-neutral-500 font-sans">
                        No olfactory notes found. Click "Add Note" above to define scent pyramid ingredients.
                      </td>
                    </tr>
                  ) : (
                    filteredNotes.map((n) => (
                      <tr key={n.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-lg overflow-hidden bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 shrink-0 flex items-center justify-center">
                              {n.thumbnailUrl || n.heroImageUrl ? (
                                <img
                                  src={n.thumbnailUrl || n.heroImageUrl}
                                  alt={n.nameEn}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="font-serif text-purple-500 font-bold text-sm">
                                  {n.nameEn.charAt(0)}
                                </span>
                              )}
                            </div>
                            <div>
                              <span className="font-semibold text-neutral-900 dark:text-white block text-sm">{n.nameEn}</span>
                              <span className="text-neutral-500 text-xs block" dir="rtl">
                                {n.nameAr}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs">
                          <div className="flex items-center gap-1 text-neutral-500 dark:text-neutral-400">
                            <span className="text-neutral-400">/notes/</span>
                            <span className="text-purple-500 font-medium">{n.slug}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 bg-purple-500/10 text-purple-600 dark:text-purple-300 border border-purple-500/30 text-xs font-bold rounded">
                            {n.family}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-neutral-700 dark:text-neutral-300 text-xs">
                          {n.originEn || "Middle East"}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-emerald-600 dark:text-emerald-400 font-medium">
                          {n.perfumesCount} products
                        </td>
                        <td className="py-3.5 px-4 text-neutral-500 max-w-xs truncate text-xs">
                          {n.descriptionEn || "Sensory description available."}
                        </td>
                        <td className="py-3.5 px-4 text-end">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setNoteToEdit(n);
                                setShowNoteModal(true);
                              }}
                              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="Edit Note"
                            >
                              <Edit3 size={14} />
                            </button>
                            <a
                              href={`/en/notes/${n.slug}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="View Note Page"
                            >
                              <ExternalLink size={14} />
                            </a>
                            <button
                              onClick={() => handleDeleteNote(n.id, n.nameEn)}
                              className="p-1.5 text-neutral-500 hover:text-rose-500 rounded hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
                              title="Delete Note"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. INVENTORY & WAREHOUSES */}
        {activeTab === "inventory" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <div className="flex items-center justify-between">
                  <span className="font-serif text-lg text-neutral-900 dark:text-white">DXB-MAIN (Dubai Central Hub)</span>
                  <span className="px-2 py-0.5 bg-black text-white dark:bg-white dark:text-black text-xs font-bold rounded">DEFAULT WAREHOUSE</span>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Allocated Sealed Units: {products.filter(p => p.warehouse === "DXB-MAIN").reduce((a, b) => a + b.stock, 0)}</p>
                <div className="text-xs font-mono text-neutral-500">Express Delivery: Dubai, Abu Dhabi, Sharjah</div>
              </div>
              <div className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <div className="flex items-center justify-between">
                  <span className="font-serif text-lg text-neutral-900 dark:text-white">RUH-HUB (Riyadh GCC Hub)</span>
                  <span className="px-2 py-0.5 bg-cyan-500/20 text-cyan-400 text-xs font-bold rounded">REGIONAL WAREHOUSE</span>
                </div>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Total Allocated Sealed Units: {products.filter(p => p.warehouse === "RUH-HUB").reduce((a, b) => a + b.stock, 0)}</p>
                <div className="text-xs font-mono text-neutral-500">Express Delivery: Riyadh, Jeddah, Khobar, GCC</div>
              </div>
            </div>
          </div>
        )}

        {/* 5. PURCHASING */}
        {activeTab === "purchasing" && (
          <div className="space-y-6">
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-6 space-y-3 rounded">
              <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-light">Supplier Purchase Orders</h3>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">Active purchase orders with official brand distributors in France, Oman, and Italy.</p>
              <div className="py-8 text-center border border-dashed border-neutral-200 dark:border-neutral-800 rounded text-xs text-neutral-500 font-sans">
                No active supplier purchase orders pending. Inbound consignments from perfume houses will appear here.
              </div>
            </div>
          </div>
        )}

        {/* 6. RETURNS */}
        {activeTab === "returns" && authSession?.token && (
          <ReturnsWorkflowTab
            token={authSession.token}
            returns={returns}
            onRefresh={refreshReturnsList}
            onToast={(type, title, message) => addToast(type, title, message)}
            onInspectOrder={(r) => {
              const match = orders.find((o) => o.id === r.orderId || o.number === r.orderNumber);
              setSelectedOrderForDetail(match || r.rawOrder || { id: r.orderId, orderNumber: r.orderNumber });
              setShowOrderDetailModal(true);
            }}
          />
        )}

        {/* 7. ORDERS */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3 text-sm text-neutral-600 dark:text-neutral-300">
              <p role="status">
                {ordersLoadState === "ready"
                  ? `Showing ${orders.length} most recent orders${dashboardMetrics?.totalOrders !== undefined ? ` of ${dashboardMetrics.totalOrders} total` : ""}. Status totals include all orders.`
                  : ordersEmptyMessage}
              </p>
              {ordersLoadState === "error" && (
                <button type="button" className="min-h-11 px-2 font-medium underline" onClick={() => void refreshOrdersList()}>
                  Retry loading orders
                </button>
              )}
            </div>
            {/* Status & Market Filters + Real-Time Live Status */}
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-3 pb-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible min-w-0">
                {["ALL", "PENDING", "PAYMENT_PENDING", "AUTHORIZED", "PAID", "FULFILLING", "PARTIALLY_SHIPPED", "SHIPPED", "DELIVERED", "CANCELLED", "PAYMENT_FAILED", "REFUNDED"].map((st) => (
                  <button
                    key={st}
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 sm:py-1 text-xs rounded-md border transition-colors font-mono whitespace-nowrap shrink-0 ${orderStatusFilter === st
                      ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white font-semibold"
                      : "bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                      }`}
                  >
                    {st === "ALL" ? "All Statuses" : st.replaceAll("_", " ")}
                    {(st === "ALL" ? dashboardMetrics?.totalOrders !== undefined : dashboardMetrics?.orderStatusCounts !== undefined) && <span className="ml-1.5 opacity-70">{st === "ALL" ? dashboardMetrics?.totalOrders : dashboardMetrics?.orderStatusCounts?.[st] ?? 0}</span>}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono font-medium text-neutral-700 dark:text-neutral-300 whitespace-nowrap shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                  <span>All orders: {dashboardMetrics?.totalOrders ?? "—"}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 w-full sm:w-auto">
                {["ALL", "AE", "SA", "KW", "QA"].map((mkt) => (
                  <button
                    key={mkt}
                    onClick={() => setOrderMarketFilter(mkt)}
                    className={`px-3 py-1.5 text-xs rounded border transition-colors whitespace-nowrap shrink-0 ${orderMarketFilter === mkt
                      ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white font-semibold"
                      : "bg-white dark:bg-neutral-950 border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white"
                      }`}
                  >
                    {mkt === "ALL" ? "All Markets" : `Market: ${mkt}`}
                  </button>
                ))}
              </div>
              <input
                type="text"
                placeholder="Search by order # or customer..."
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="w-full sm:w-72 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-xs text-neutral-900 dark:text-white px-3 py-2 sm:py-1.5 rounded focus:outline-none"
              />
            </div>

            {/* MOBILE ORDERS CARDS (< md) */}
            <div className="space-y-3 md:hidden">
              {filteredOrders.length === 0 ? (
                <div className="p-8 text-center text-neutral-500 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  {ordersEmptyMessage}
                </div>
              ) : (
                filteredOrders.map((o) => (
                  <div
                    key={o.id}
                    onClick={() => {
                      setSelectedOrderForDetail(o);
                      setShowOrderDetailModal(true);
                    }}
                    className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm hover:border-neutral-400 dark:hover:border-neutral-600 transition-all cursor-pointer space-y-3"
                  >
                    {/* Top Row: Order #, Status, Market */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-neutral-900 dark:text-white">
                          {o.number}
                        </span>
                        <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-mono font-bold rounded">
                          {o.market}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 text-xs font-mono font-semibold uppercase rounded ${o.status === "DELIVERED"
                          ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/30"
                          : o.status === "SHIPPED"
                            ? "bg-blue-500/10 text-blue-600 border border-blue-500/30"
                            : o.status === "FULFILLING"
                              ? "bg-purple-500/10 text-purple-600 border border-purple-500/30"
                              : o.status === "PAID"
                                ? "bg-cyan-500/10 text-cyan-600 border border-cyan-500/30"
                                : o.status === "CANCELLED"
                                  ? "bg-rose-500/10 text-rose-600 border border-rose-500/30"
                                  : "bg-amber-500/10 text-amber-600 border border-amber-500/30"
                          }`}
                      >
                        {o.status}
                      </span>
                    </div>

                    {/* Customer & Date */}
                    <div className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium text-neutral-900 dark:text-neutral-100 block">
                          {o.customer}
                        </span>
                        {o.email && (
                          <span className="text-xs text-neutral-600 dark:text-neutral-400 font-mono block">
                            {o.email}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono text-neutral-600 dark:text-neutral-400">{o.date}</span>
                    </div>

                    {/* Financials & Line Items */}
                    <div className="flex items-center justify-between pt-2 border-t border-neutral-100 dark:border-neutral-900 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-base text-neutral-900 dark:text-white">
                          {o.amount}
                        </span>
                        <span className="text-xs font-mono font-semibold text-cyan-600 dark:text-cyan-400 uppercase">
                          {o.method}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-xs font-mono text-neutral-700 dark:text-neutral-300 font-medium">
                        <Package size={12} />
                        {o.items?.length || 1} {(o.items?.length || 1) === 1 ? "bottle" : "bottles"}
                      </span>
                    </div>

                    {/* Action Controls */}
                    <div
                      className="pt-2 border-t border-neutral-100 dark:border-neutral-900 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={o.status}
                        aria-label={`Change status for order ${o.number}`}
                        onChange={(e) => requestOrderStatusChange(o, e.target.value)}
                        className="bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs px-2.5 py-2 rounded focus:outline-none font-medium flex-1 max-w-[150px]"
                      >
                        <option value="PENDING">PENDING</option>
                        <option value="PAID">PAID</option>
                        <option value="FULFILLING">FULFILLING</option>
                        <option value="SHIPPED">SHIPPED</option>
                        <option value="DELIVERED">DELIVERED</option>
                        <option value="CANCELLED">CANCELLED</option>
                      </select>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedOrderForDetail(o);
                            setShowOrderDetailModal(true);
                          }}
                          className="px-3 py-1.5 rounded bg-black dark:bg-white text-white dark:text-black font-semibold text-xs flex items-center gap-1 shadow-sm"
                        >
                          <Eye size={12} />
                          <span>Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResendNotification(o.id, "whatsapp")}
                          title="Send WhatsApp"
                          className="p-1.5 rounded bg-[#128C7E]/10 hover:bg-[#128C7E]/20 text-[#128C7E] border border-[#128C7E]/30"
                        >
                          <MessageSquare size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResendNotification(o.id, "email")}
                          title="Send Email"
                          className="p-1.5 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700"
                        >
                          <Mail size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* DESKTOP & LAPTOP ORDERS TABLE (hidden on mobile, visible md+) */}
            <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto rounded-lg shadow-sm">
              <table className="w-full text-start text-xs font-sans min-w-[980px]">
                <thead className="bg-neutral-50 dark:bg-neutral-900/60 text-neutral-700 dark:text-neutral-300 font-semibold uppercase tracking-wider text-xs border-b border-neutral-200 dark:border-neutral-800">
                  <tr>
                    <th className="py-3.5 px-4 text-start min-w-[200px]">Order ID / Client</th>
                    <th className="py-3.5 px-4 text-start min-w-[110px]">Line Items</th>
                    <th className="py-3.5 px-4 text-start min-w-[120px]">Total Amount</th>
                    <th className="py-3.5 px-4 text-start min-w-[130px]">Payment Provider</th>
                    <th className="py-3.5 px-4 text-start min-w-[80px]">Market</th>
                    <th className="py-3.5 px-4 text-start min-w-[120px]">Date / Timeline</th>
                    <th className="py-3.5 px-4 text-start min-w-[140px]">Status Workflow</th>
                    <th className="py-3.5 px-4 text-end min-w-[180px]">Inspect & Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-neutral-500 font-sans">
                        {ordersEmptyMessage}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => {
                          setSelectedOrderForDetail(o);
                          setShowOrderDetailModal(true);
                        }}
                        className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-neutral-900 dark:text-white block hover:text-cyan-500 dark:hover:text-cyan-400 transition-colors">
                            {o.number}
                          </span>
                          <span className="text-neutral-700 dark:text-neutral-300 text-xs font-medium block mt-0.5">
                            {o.customer}
                          </span>
                          {o.email && (
                            <span className="text-neutral-500 dark:text-neutral-400 text-xs block font-mono">
                              {o.email}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-mono text-xs text-neutral-700 dark:text-neutral-300 font-medium">
                            <Package size={12} className="text-neutral-400" />
                            {o.items?.length || 1} {(o.items?.length || 1) === 1 ? "bottle" : "bottles"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-neutral-900 dark:text-white">
                          {o.amount}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-cyan-600 dark:text-cyan-400">
                          {o.method}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 text-xs font-bold rounded">
                            {o.market}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-neutral-500 dark:text-neutral-400 whitespace-nowrap">
                          {o.date}
                        </td>
                        <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                          <select
                            value={o.status}
                            aria-label={`Change status for order ${o.number}`}
                            onChange={(e) => requestOrderStatusChange(o, e.target.value)}
                            className="bg-white dark:bg-black border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white text-xs px-2.5 py-1.5 rounded focus:outline-none font-medium cursor-pointer"
                          >
                            <option value="PENDING">PENDING</option>
                            <option value="PAID">PAID</option>
                            <option value="FULFILLING">FULFILLING</option>
                            <option value="SHIPPED">SHIPPED</option>
                            <option value="DELIVERED">DELIVERED</option>
                            <option value="CANCELLED">CANCELLED</option>
                          </select>
                        </td>
                        <td className="py-3.5 px-4 text-end" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedOrderForDetail(o);
                                setShowOrderDetailModal(true);
                              }}
                              title="Inspect Full Order Dossier & Tracking"
                              className="px-2.5 py-1 rounded bg-black dark:bg-white text-white dark:text-black font-semibold text-xs flex items-center gap-1 hover:opacity-90 transition-opacity shadow-sm whitespace-nowrap"
                            >
                              <Eye size={12} />
                              <span>Details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResendNotification(o.id, "whatsapp")}
                              title="Send WhatsApp"
                              className="px-2 py-1 rounded bg-[#128C7E]/10 hover:bg-[#128C7E]/20 text-[#128C7E] border border-[#128C7E]/30 text-xs font-medium flex items-center gap-1 transition-colors"
                            >
                              <MessageSquare size={12} />
                              <span className="hidden xl:inline">WhatsApp</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResendNotification(o.id, "email")}
                              title="Send Email"
                              className="px-2 py-1 rounded bg-neutral-100 hover:bg-neutral-200 dark:bg-neutral-900 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700 text-xs font-medium flex items-center gap-1 transition-colors"
                            >
                              <Mail size={12} />
                              <span className="hidden xl:inline">Email</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 8. REVIEWS MODERATION */}
        {activeTab === "reviews" && (() => {
          const approvedReviews = reviews.filter((r) => r.status === "APPROVED");
          const pendingCount = reviews.filter((r) => r.status === "PENDING" || !r.status).length;
          const avgScore = approvedReviews.length > 0
            ? (approvedReviews.reduce((sum, r) => sum + Number(r.rating || 5), 0) / approvedReviews.length).toFixed(1)
            : "5.0";

          const filteredReviews = reviews.filter((r) => {
            if (reviewStatusFilter !== "ALL" && r.status !== reviewStatusFilter) return false;
            if (reviewSearch.trim()) {
              const q = reviewSearch.toLowerCase();
              return (
                (r.product && r.product.toLowerCase().includes(q)) ||
                (r.customer && r.customer.toLowerCase().includes(q)) ||
                (r.title && r.title.toLowerCase().includes(q)) ||
                (r.review && r.review.toLowerCase().includes(q))
              );
            }
            return true;
          });

          return (
            <div className="space-y-6">
              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 font-mono">Total Reviews</span>
                  <div className="font-serif text-2xl font-light text-neutral-900 dark:text-white mt-1">
                    {reviews.length}
                  </div>
                </div>
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 font-mono">Pending Approval</span>
                  <div className="font-serif text-2xl font-light text-amber-500 mt-1">
                    {pendingCount}
                  </div>
                </div>
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 font-mono">Approved Active</span>
                  <div className="font-serif text-2xl font-light text-emerald-500 mt-1">
                    {approvedReviews.length}
                  </div>
                </div>
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded-lg">
                  <span className="text-xs uppercase tracking-wider text-neutral-500 font-mono">Storefront Average</span>
                  <div className="font-serif text-2xl font-light text-neutral-900 dark:text-white mt-1 flex items-center gap-1.5">
                    <span>{avgScore}</span>
                    <span className="text-amber-500 text-base">★</span>
                  </div>
                </div>
              </div>

              {/* Filter and Search Bar */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto">
                  {["ALL", "PENDING", "APPROVED", "REJECTED"].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setReviewStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs rounded-md border transition-colors font-mono ${reviewStatusFilter === st
                        ? "bg-black text-white dark:bg-white dark:text-black border-black dark:border-white font-medium"
                        : "bg-white dark:bg-black border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white"
                        }`}
                    >
                      {st === "ALL" ? `All Reviews (${reviews.length})` : `${st} (${reviews.filter((r) => (st === "PENDING" ? r.status === "PENDING" || !r.status : r.status === st)).length})`}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Search reviews by fragrance, customer, keyword..."
                  value={reviewSearch}
                  onChange={(e) => setReviewSearch(e.target.value)}
                  className="w-full sm:w-72 bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-xs text-neutral-900 dark:text-white px-3 py-1.5 rounded focus:outline-none"
                />
              </div>

              {/* MOBILE REVIEWS CARDS (hidden on md+, visible on mobile) */}
              <div className="block md:hidden space-y-3">
                {filteredReviews.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-500">
                    No customer reviews match your filter.
                  </div>
                ) : (
                  filteredReviews.map((r) => (
                    <div
                      key={r.id}
                      className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-sm space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="font-semibold text-xs text-neutral-900 dark:text-white block">
                            {r.product}
                          </span>
                          <span className="text-xs text-neutral-500 dark:text-neutral-400">By {r.customer}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 text-xs font-bold rounded shrink-0 ${r.status === "APPROVED"
                            ? "bg-black text-white dark:bg-white dark:text-black"
                            : r.status === "REJECTED"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-300 dark:border-rose-900"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-300 dark:border-amber-900"
                            }`}
                        >
                          {r.status || "PENDING"}
                        </span>
                      </div>

                      <div className="bg-neutral-50 dark:bg-neutral-900/60 p-2.5 rounded border border-neutral-200 dark:border-neutral-800 text-xs space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-amber-500 font-semibold text-xs">★ {r.rating} / 5</span>
                          {r.title && <span className="text-neutral-900 dark:text-white font-medium text-xs">"{r.title}"</span>}
                        </div>
                        {r.review && <p className="text-neutral-600 dark:text-neutral-300 text-xs">{r.review}</p>}
                        <div className="font-mono text-xs text-neutral-500 dark:text-neutral-400 flex items-center gap-3">
                          <span>Longevity: <strong className="text-neutral-700 dark:text-neutral-300">{r.longevity || 4}/5</strong></span>
                          <span>•</span>
                          <span>Sillage: <strong className="text-neutral-700 dark:text-neutral-300">{r.sillage || 4}/5</strong></span>
                          {r.isVerifiedPurchase && <span className="text-emerald-600 dark:text-emerald-400">✓ Verified Purchase</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {r.status !== "APPROVED" && (
                          <button
                            type="button"
                            onClick={() => handleReviewAction(r.id, "APPROVED")}
                            className="flex-1 py-1.5 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-semibold rounded shadow-sm text-center"
                          >
                            Approve
                          </button>
                        )}
                        {r.status !== "REJECTED" && (
                          <button
                            type="button"
                            onClick={() => handleReviewAction(r.id, "REJECTED")}
                            className="flex-1 py-1.5 border border-amber-300 dark:border-amber-900/50 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-700 dark:text-amber-400 text-xs font-medium rounded text-center"
                          >
                            Reject
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => promptDeleteReview(r)}
                          className="p-1.5 border border-neutral-300 dark:border-neutral-700 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-neutral-500 hover:text-rose-600 rounded transition-colors"
                          title="Delete Review"
                          aria-label="Delete Review"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* DESKTOP & LAPTOP REVIEWS TABLE (hidden on mobile, visible md+) */}
              <div className="hidden md:block border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 overflow-x-auto rounded-lg shadow-sm">
                <table className="w-full text-start text-xs font-sans min-w-[850px]">
                  <thead className="bg-neutral-50 dark:bg-neutral-900/80 text-neutral-700 dark:text-neutral-200 font-semibold uppercase tracking-wider text-xs border-b border-neutral-200 dark:border-neutral-800">
                    <tr>
                      <th className="py-3.5 px-4 text-start min-w-[200px]">Product / Customer</th>
                      <th className="py-3.5 px-4 text-start min-w-[240px]">Title, Rating & Impression</th>
                      <th className="py-3.5 px-4 text-start min-w-[170px]">Longevity / Sillage</th>
                      <th className="py-3.5 px-4 text-start min-w-[120px]">Status</th>
                      <th className="py-3.5 px-4 text-end min-w-[170px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {filteredReviews.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12 text-center text-neutral-500 font-sans">
                          No customer reviews match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredReviews.map((r) => (
                        <tr key={r.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-900/50 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-neutral-900 dark:text-white block">{r.product}</span>
                            <span className="text-neutral-500 dark:text-neutral-400 text-xs">{r.customer}</span>
                            {r.isVerifiedPurchase && (
                              <span className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-mono mt-0.5">
                                ✓ Verified Purchase
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 max-w-sm">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-amber-500 font-medium">★ {r.rating} / 5</span>
                              {r.title && <span className="text-neutral-900 dark:text-white font-medium">"{r.title}"</span>}
                            </div>
                            {r.review && (
                              <p className="text-neutral-600 dark:text-neutral-400 text-xs line-clamp-2">
                                {r.review}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-neutral-600 dark:text-neutral-400">
                            L: {r.longevity || 4}/5 • S: {r.sillage || 4}/5
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 text-xs font-bold rounded ${r.status === "APPROVED"
                                ? "bg-black text-white dark:bg-white dark:text-black"
                                : r.status === "REJECTED"
                                  ? "bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-300 dark:border-rose-900"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-300 dark:border-amber-900"
                                }`}
                            >
                              {r.status || "PENDING"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-end">
                            <div className="flex items-center justify-end gap-1.5">
                              {r.status !== "APPROVED" && (
                                <button
                                  type="button"
                                  onClick={() => handleReviewAction(r.id, "APPROVED")}
                                  className="px-2.5 py-1.5 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-medium rounded shadow-sm"
                                >
                                  Approve
                                </button>
                              )}
                              {r.status !== "REJECTED" && (
                                <button
                                  type="button"
                                  onClick={() => handleReviewAction(r.id, "REJECTED")}
                                  className="px-2.5 py-1.5 border border-amber-300 dark:border-amber-900/50 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-700 dark:text-amber-400 text-xs rounded"
                                >
                                  Reject
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => promptDeleteReview(r)}
                                className="p-1.5 border border-neutral-300 dark:border-neutral-700 hover:border-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-neutral-500 hover:text-rose-600 rounded transition-colors"
                                title="Delete Review"
                                aria-label="Delete Review"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {/* 9. MARKETS & GCC VAT */}
        {activeTab === "markets" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="font-serif text-lg text-neutral-900 dark:text-white">United Arab Emirates (AE)</span>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Currency: AED • Standard VAT: 5.0%</p>
                <span className="inline-block px-2.5 py-0.5 bg-black text-white dark:bg-white dark:text-black text-xs font-bold rounded">PRIMARY ACTIVE MARKET</span>
              </div>
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="font-serif text-lg text-neutral-900 dark:text-white">Kingdom of Saudi Arabia (SA)</span>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Currency: SAR • Standard VAT: 15.0%</p>
                <span className="inline-block px-2.5 py-0.5 bg-cyan-500/20 text-cyan-400 text-xs font-bold rounded">ACTIVE CROSS-BORDER</span>
              </div>
              <div className="p-5 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 space-y-2 rounded">
                <span className="font-serif text-lg text-neutral-900 dark:text-white">State of Qatar (QA) & Kuwait (KW)</span>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Currencies: QAR / KWD • DDP Express</p>
                <span className="inline-block px-2.5 py-0.5 bg-slate-800 text-neutral-200 dark:text-neutral-300 text-xs font-bold rounded">WHITE-GLOVE GCC</span>
              </div>
            </div>
          </div>
        )}

        {/* 10. BANNERS & HOMEPAGE CMS */}
        {activeTab === "banners" && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h2 className="font-serif text-lg text-neutral-900 dark:text-white font-light">Promotional Banners & Sliders</h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">Configure hero sliders, campaign banners, and announcements.</p>
              </div>
              <button
                type="button"
                onClick={handleOpenAddBanner}
                className="px-4 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-semibold rounded flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Plus size={15} />
                <span>+ Add New Banner</span>
              </button>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: "ALL", label: `All Banners (${banners.length})` },
                { id: "HERO_SLIDER", label: `Hero Sliders (${banners.filter((b) => b.slot === "HERO_SLIDER").length})` },
                { id: "DEALS", label: `Offer & Deal Banners (${banners.filter((b) => b.slot === "CAMPAIGN_MID" || b.slot === "PROMO_STRIP").length})` },
                { id: "ANNOUNCEMENT_BAR", label: `Announcement Bars (${banners.filter((b) => b.slot === "ANNOUNCEMENT_BAR").length})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  onClick={() => setBannerSlotFilter(pill.id)}
                  className={`px-3 py-1.5 text-xs rounded transition-colors ${bannerSlotFilter === pill.id
                    ? "bg-black text-white dark:bg-white dark:text-black font-medium"
                    : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-900 dark:text-neutral-400 dark:hover:bg-neutral-800"
                    }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 p-4 dark:border-neutral-700">
              <div><h3 className="font-medium">Global Hero Design</h3><p className="text-sm text-neutral-500">One layout, size, text style and button design for every hero slide.</p></div>
              <button type="button" onClick={handleOpenGlobalHeroDesign} className="rounded border border-neutral-400 px-4 py-2 text-sm">Edit Global Hero Design</button>
            </div>
            {/* Banners List */}
            <div className="grid grid-cols-1 gap-4">
              {banners.filter((b) => {
                if (bannerSlotFilter === "ALL") return true;
                if (bannerSlotFilter === "DEALS") return b.slot === "CAMPAIGN_MID" || b.slot === "PROMO_STRIP";
                return b.slot === bannerSlotFilter;
              }).length === 0 ? (
                <div className="p-8 text-center border border-dashed border-neutral-300 dark:border-neutral-800 rounded-lg text-xs text-neutral-500 font-sans space-y-3">
                  <p>No promotional banners found in this view. Click "Add New Banner" to publish hero campaigns, special offers, or announcements.</p>
                  <div>
                    <button
                      type="button"
                      onClick={handleOpenAddBanner}
                      className="px-4 py-2 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-semibold rounded inline-flex items-center gap-1.5 transition-colors shadow-sm"
                    >
                      <Plus size={14} />
                      <span>+ Add New Banner</span>
                    </button>
                  </div>
                </div>
              ) : (
                banners
                  .filter((b) => {
                    if (bannerSlotFilter === "ALL") return true;
                    if (bannerSlotFilter === "DEALS") return b.slot === "CAMPAIGN_MID" || b.slot === "PROMO_STRIP";
                    return b.slot === bannerSlotFilter;
                  })
                  .map((b) => (
                    <div key={b.id} className="p-4 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded flex gap-4 items-center">
                      <img src={b.imageUrl} alt="" className="w-24 h-16 object-cover rounded border border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900" />
                      <div className="flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-2.5 py-0.5 text-xs font-bold rounded ${SLOT_COLORS[b.slot] || "bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-neutral-700"}`}>
                            {SLOT_LABELS[b.slot] || b.slot}
                          </span>
                          {b.eyebrowEn && (
                            <span className="text-xs font-mono text-amber-600 dark:text-amber-400 uppercase tracking-wider font-semibold">
                              {b.eyebrowEn}
                            </span>
                          )}
                          <span className="font-serif text-sm text-neutral-900 dark:text-white font-medium">{b.titleEn}</span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-1">{b.subtitleEn}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">Link: {b.ctaUrl || "/shop"}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded border border-neutral-200 dark:border-neutral-700">
                            Web: {b.showOnDesktop === false ? "Hidden" : `Img ${b.desktopImagePosition || (b.slot === "CAMPAIGN_MID" ? "LEFT" : "RIGHT")}`}
                          </span>
                          <span className="text-[10px] font-mono px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded border border-neutral-200 dark:border-neutral-700">
                            Mobile: {b.showOnMobile === false ? "Hidden" : `Img ${b.mobileImagePosition || "BOTTOM"}`}
                          </span>
                          {b.overlayLabelEn && (
                            <span className="text-xs font-mono px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded border border-neutral-200 dark:border-neutral-700">
                              {b.overlayLabelEn}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleOpenEditBanner(b)}
                          className="p-1.5 text-neutral-500 hover:text-black dark:hover:text-white rounded transition-colors"
                          title="Edit Banner"
                        >
                          <Edit3 size={16} />
                        </button>
                        <button
                          onClick={() => toggleBannerActive(b.id)}
                          role="switch"
                          aria-checked={b.isActive}
                          aria-label={`${b.isActive ? "Deactivate" : "Activate"} ${b.titleEn}`}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors ${b.isActive ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300" : "border-neutral-300 bg-neutral-100 text-neutral-600 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300"}`}
                          title={b.isActive ? "Active: click to deactivate" : "Inactive: click to activate"}
                        >
                          {b.isActive ? <Eye size={14} /> : <EyeOff size={14} />}
                          {b.isActive ? "Active" : "Inactive"}
                        </button>
                        <button
                          onClick={() => deleteBanner(b.id)}
                          className="p-1.5 text-neutral-500 hover:text-rose-500 dark:hover:text-rose-400 rounded transition-colors"
                          title="Delete Banner"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
              )}
            </div>

            {/* Add / Edit Banner Modal with Live Mobile & Web Preview */}
            <BannerModal
              isGlobalDesign={isGlobalHeroDesign}
              heroDesign={globalHeroDesign || undefined}
              isOpen={showBannerForm}
              isEditing={Boolean(editingBanner)}
              isSaving={isSavingBanner}
              saveError={bannerSaveError}
              bannerForm={bannerForm}
              setBannerForm={setBannerForm}
              onClose={resetBannerForm}
              onSave={isGlobalHeroDesign ? handleSaveGlobalHeroDesign : handleSaveBanner}
            />

            {/* Homepage Section Order */}
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-5 rounded space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-serif text-base text-neutral-900 dark:text-white font-medium">Homepage Visual Section Reordering</h3>
                {Object.keys(SECTION_LABELS).some((type) => !sections.some((s) => s.sectionType === type)) && (
                  <select
                    aria-label="Add homepage section"
                    defaultValue=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) {
                        void createSection(val);
                        e.target.value = "";
                      }
                    }}
                    className="h-9 rounded-lg border border-neutral-300 bg-white px-3 text-xs text-neutral-800 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
                  >
                    <option value="">+ Add section…</option>
                    {Object.entries(SECTION_LABELS)
                      .filter(([type]) => !sections.some((s) => s.sectionType === type))
                      .map(([type, label]) => (
                        <option key={type} value={type}>{label}</option>
                      ))}
                  </select>
                )}
              </div>
              {sections.length === 0 ? (
                <p className="text-xs text-neutral-500">No homepage sections are configured yet. Add a section above to begin.</p>
              ) : (
              <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {sections.map((section, idx) => (
                  <div key={section.id}>
                  <div className="py-2.5 flex items-center justify-between">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono text-neutral-500">{idx + 1}.</span>
                      <div className="min-w-0">
                        <span className="text-xs text-neutral-900 dark:text-white font-medium">{SECTION_LABELS[section.sectionType] || section.sectionType}</span>
                        {section.titleEn && (
                          <span className="block truncate text-[11px] text-neutral-500 dark:text-neutral-400">{section.titleEn}</span>
                        )}
                      </div>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${section.isVisible ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" : "bg-neutral-100 text-neutral-500 dark:bg-neutral-800"}`}>{section.isVisible ? "Shown" : "Hidden"}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCarouselSection(null);
                          setEditingContentSection(editingContentSection === section.sectionType ? null : section.sectionType);
                        }}
                        className="min-h-9 rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                      >
                        Edit
                      </button>
                      {(section.sectionType === "HERO_BANNER" || section.sectionType === "HOUSES_GRID") && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingContentSection(null);
                            setEditingCarouselSection(editingCarouselSection === section.sectionType ? null : section.sectionType);
                          }}
                          className="min-h-9 rounded-lg border border-neutral-300 px-3 text-xs font-medium text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                        >
                          Manage
                        </button>
                      )}
                      <button
                        onClick={() => moveSectionUp(idx)}
                        disabled={idx === 0}
                        aria-label={`Move ${SECTION_LABELS[section.sectionType] || section.sectionType} up`}
                        className="grid size-9 place-items-center text-neutral-500 dark:text-neutral-400 disabled:opacity-30"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        onClick={() => moveSectionDown(idx)}
                        disabled={idx === sections.length - 1}
                        aria-label={`Move ${SECTION_LABELS[section.sectionType] || section.sectionType} down`}
                        className="grid size-9 place-items-center text-neutral-500 dark:text-neutral-400 disabled:opacity-30"
                      >
                        <ChevronDown size={14} />
                      </button>
                      <button
                        onClick={() => toggleSectionVisible(section.id)}
                        aria-label={`${section.isVisible ? "Hide" : "Show"} ${SECTION_LABELS[section.sectionType] || section.sectionType}`}
                        className={`grid size-9 place-items-center ${section.isVisible ? "text-emerald-500" : "text-neutral-500"}`}
                      >
                        {section.isVisible ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSection(section.sectionType)}
                        aria-label={`Remove ${SECTION_LABELS[section.sectionType] || section.sectionType}`}
                        className="grid size-9 place-items-center text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {editingContentSection === section.sectionType && <HomepageSectionContentEditor
                    key={`content-${section.id}`}
                    section={section}
                    saving={savingCarouselSection}
                    onSave={saveSectionContent}
                    onCancel={() => setEditingContentSection(null)}
                  />}
                  {editingCarouselSection === section.sectionType && <HomepageCarouselSettings
                    key={section.id}
                    section={section}
                    brands={brands.map((brand) => ({ name: brand.name, slug: brand.slug }))}
                    saving={savingCarouselSection}
                    onSave={saveCarouselSection}
                    onCancel={() => setEditingCarouselSection(null)}
                  />}
                  </div>
                ))}
              </div>
              )}
            </div>

            {/* Active Catalog Deals & Special Offers Showcase */}
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-5 rounded space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <div>
                  <h3 className="font-serif text-base text-neutral-900 dark:text-white font-medium flex items-center gap-2">
                    <Sparkles size={16} className="text-amber-500" />
                    <span>Catalog Deals & Active Reductions ({catalogDeals.length})</span>
                  </h3>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">
                    Fragrances with promotional pricing (Compare-At Price &gt; Selling Price). These appear automatically under deals and special promotions.
                  </p>
                </div>
                <a
                  href="/shop?deal=true"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs text-neutral-600 dark:text-neutral-400 hover:text-black dark:hover:text-white flex items-center gap-1 transition-colors"
                >
                  <span>Preview Deals on Storefront</span>
                  <ExternalLink size={12} />
                </a>
              </div>

              {catalogDeals.length === 0 ? (
                <div className="p-6 text-center border border-dashed border-neutral-200 dark:border-neutral-800 rounded text-xs text-neutral-500 font-sans">
                  No products currently discounted. In the Products tab, edit any product variant and set "Base / Regular Price" higher than "Selling Price" to create an active deal discount.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {catalogDeals.map((deal, idx) => (
                    <div
                      key={`${deal.productId}-${deal.volume}-${idx}`}
                      className="p-3 bg-neutral-50 dark:bg-neutral-900/50 border border-neutral-200 dark:border-neutral-800 rounded flex gap-3 items-center"
                    >
                      <img src={deal.image} alt="" className="w-12 h-14 object-cover rounded border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-black" />
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-sans text-neutral-500 dark:text-neutral-400 block truncate">{deal.brand} · {deal.volume}</span>
                        <h4 className="text-xs font-serif font-medium text-neutral-900 dark:text-white truncate">{deal.name}</h4>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 font-mono">{deal.dealPrice} AED</span>
                          <span className="text-xs text-neutral-400 line-through font-mono">{deal.regularPrice} AED</span>
                          <span className="px-2 py-0.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold rounded">
                            -{deal.discountPct}% OFF
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* HOMEPAGE COLLECTIONS DISPLAY MANAGEMENT TAB */}
        {activeTab === "homepage-collections" && (
          <div className="max-w-7xl">
            <HomepageCollectionsManager
              authHeaders={{
                ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
              }}
              onSaved={(homepageCollections) => {
                setDesignConfigState((prev) => ({
                  ...prev,
                  homepageCollections,
                }));
              }}
              onNotification={(msg, type) => {
                addToast(
                  type === "error" ? "system" : "order",
                  type === "error" ? "Homepage Collections Error" : "Homepage Collections Saved",
                  msg,
                );
              }}
            />
          </div>
        )}

        {/* 11. SOCIAL MEDIA & STOREFRONT SETTINGS TAB */}
        {activeTab === "settings" && (
          <div className="space-y-10 max-w-6xl">
            {authSession?.user.role === "SUPER_ADMIN" && (
              <AdminMaintenanceSettings token={authSession.token} />
            )}
            <StorefrontDesignStudio
              authHeaders={{
                ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
              }}
              onPublishedConfigChange={(cfg) => setDesignConfigState(cfg)}
              onNotification={(msg, type) => {
                addToast(
                  type === "error" ? "system" : "order",
                  type === "error" ? "Design Settings Alert" : "Storefront Design Synced",
                  msg,
                );
              }}
            />

            <AdminPaymentSettings
              token={authSession?.token}
              onToast={(type, title, message) => addToast(type, title, message)}
            />

            <AdminDeliverySettings token={authSession?.token} />

            <AdminPolicySettings token={authSession?.token} />

          <form onSubmit={handleSaveSettings} className="space-y-8 max-w-4xl">
            {settingsFeedback && (
              <div className="p-4 bg-emerald-950/40 border border-emerald-500/40 text-emerald-300 text-xs rounded flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>{settingsFeedback}</span>
              </div>
            )}

            {/* Social Media Links Section */}
            <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-6">
              <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
                <div>
                  <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-light flex items-center gap-2">
                    <Share2 size={18} className="text-accent" />
                    <span>Official Social Media Channels</span>
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Configure official links displayed across Storefront Footer, Mobile Drawer, and Schema.org.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {/* Instagram */}
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-neutral-900 dark:text-white">Instagram Profile</label>
                    <a
                      href={storeSettings.instagramUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline flex items-center gap-1 font-mono text-xs"
                    >
                      <span>Open profile</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Handle / Username:</span>
                    <input
                      type="text"
                      value={storeSettings.instagramHandle}
                      onChange={(e) => setStoreSettings({ ...storeSettings, instagramHandle: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Full URL:</span>
                    <input
                      type="url"
                      value={storeSettings.instagramUrl}
                      onChange={(e) => setStoreSettings({ ...storeSettings, instagramUrl: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                </div>

                {/* WhatsApp VIP Concierge */}
                <div className="p-4 bg-white dark:bg-black border border-[#25D366]/30 rounded space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-[#A8E6B8] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-[#25D366] animate-pulse"></span>
                      <span>WhatsApp VIP Concierge</span>
                    </label>
                    <a
                      href={`https://wa.me/${storeSettings.whatsappNumber}?text=${encodeURIComponent(storeSettings.whatsappDefaultMsg)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-400 hover:underline flex items-center gap-1 font-mono text-xs"
                    >
                      <span>Open chat</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Display Hotline:</span>
                    <input
                      type="text"
                      value={storeSettings.whatsappPhone}
                      onChange={(e) => setStoreSettings({ ...storeSettings, whatsappPhone: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Clean International Number (No +):</span>
                    <input
                      type="text"
                      value={storeSettings.whatsappNumber}
                      onChange={(e) => setStoreSettings({ ...storeSettings, whatsappNumber: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Default Pre-filled Greeting:</span>
                    <input
                      type="text"
                      value={storeSettings.whatsappDefaultMsg}
                      onChange={(e) => setStoreSettings({ ...storeSettings, whatsappDefaultMsg: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded text-xs"
                    />
                  </div>
                </div>

                {/* TikTok */}
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-neutral-900 dark:text-white">TikTok Channel</label>
                    <a
                      href={storeSettings.tiktokUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline flex items-center gap-1 font-mono text-xs"
                    >
                      <span>Open channel</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Handle:</span>
                    <input
                      type="text"
                      value={storeSettings.tiktokHandle}
                      onChange={(e) => setStoreSettings({ ...storeSettings, tiktokHandle: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">URL:</span>
                    <input
                      type="url"
                      value={storeSettings.tiktokUrl}
                      onChange={(e) => setStoreSettings({ ...storeSettings, tiktokUrl: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                </div>

                {/* X / Twitter */}
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-neutral-900 dark:text-white">X / Twitter</label>
                    <a
                      href={storeSettings.twitterUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline flex items-center gap-1 font-mono text-xs"
                    >
                      <span>Open profile</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">Handle:</span>
                    <input
                      type="text"
                      value={storeSettings.twitterHandle}
                      onChange={(e) => setStoreSettings({ ...storeSettings, twitterHandle: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                  <div>
                    <span className="text-neutral-500 dark:text-neutral-400 block text-xs mb-1">URL:</span>
                    <input
                      type="url"
                      value={storeSettings.twitterUrl}
                      onChange={(e) => setStoreSettings({ ...storeSettings, twitterUrl: e.target.value })}
                      className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                    />
                  </div>
                </div>

                {/* YouTube */}
                <div className="p-4 bg-white dark:bg-black border border-neutral-200 dark:border-neutral-800 rounded space-y-2 md:col-span-2">
                  <div className="flex items-center justify-between">
                    <label className="font-semibold text-neutral-900 dark:text-white">YouTube Luxury Film Atelier</label>
                    <a
                      href={storeSettings.youtubeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline flex items-center gap-1 font-mono text-xs"
                    >
                      <span>Open channel</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>
                  <input
                    type="url"
                    value={storeSettings.youtubeUrl}
                    onChange={(e) => setStoreSettings({ ...storeSettings, youtubeUrl: e.target.value })}
                    className="w-full bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white p-2 rounded font-mono text-xs"
                  />
                </div>
              </div>
            </div>

            {/* Announcement Bar & Hotline */}
            <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-4 text-xs">
              <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-light">Storefront Announcement Bar & Client Care</h3>
              <div>
                <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Announcement Bar Text (English)</label>
                <input
                  type="text"
                  value={storeSettings.announcementBarEn}
                  onChange={(e) => setStoreSettings({ ...storeSettings, announcementBarEn: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-sans"
                />
              </div>
              <div>
                <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Announcement Bar Text (Arabic)</label>
                <input
                  type="text"
                  dir="rtl"
                  value={storeSettings.announcementBarAr}
                  onChange={(e) => setStoreSettings({ ...storeSettings, announcementBarAr: e.target.value })}
                  className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-sans"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Concierge Email</label>
                  <input
                    type="email"
                    value={storeSettings.conciergeEmail}
                    onChange={(e) => setStoreSettings({ ...storeSettings, conciergeEmail: e.target.value })}
                    className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Concierge Phone</label>
                  <input
                    type="text"
                    value={storeSettings.conciergePhone}
                    onChange={(e) => setStoreSettings({ ...storeSettings, conciergePhone: e.target.value })}
                    className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-mono"
                  />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Free Delivery Minimum (AED)</label>
                  <input
                    type="number"
                    value={storeSettings.freeShippingThreshold}
                    onChange={(e) => setStoreSettings({ ...storeSettings, freeShippingThreshold: Number(e.target.value) })}
                    className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded font-mono"
                  />
                </div>
              </div>
            </div>

            {/* Footer Content */}
            <div className="p-6 bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded space-y-5 text-xs">
              <div>
                <h3 className="font-serif text-lg text-neutral-900 dark:text-white font-light">Footer Content</h3>
                <p className="text-neutral-500 dark:text-neutral-400 mt-1">Manage the footer copy and section headings shown on the English and Arabic storefronts.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Brand tagline (English)</label>
                  <textarea rows={4} value={storeSettings.footerTaglineEn} onChange={(e) => setStoreSettings({ ...storeSettings, footerTaglineEn: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Brand tagline (Arabic)</label>
                  <textarea rows={4} dir="rtl" value={storeSettings.footerTaglineAr} onChange={(e) => setStoreSettings({ ...storeSettings, footerTaglineAr: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Regional presence (English)</label>
                  <input type="text" value={storeSettings.footerRegionsEn} onChange={(e) => setStoreSettings({ ...storeSettings, footerRegionsEn: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Regional presence (Arabic)</label>
                  <input type="text" dir="rtl" value={storeSettings.footerRegionsAr} onChange={(e) => setStoreSettings({ ...storeSettings, footerRegionsAr: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {([
                  ["Social heading", "footerSocialTitleEn", "footerSocialTitleAr"],
                  ["Collection heading", "footerCollectionTitleEn", "footerCollectionTitleAr"],
                  ["Houses heading", "footerHousesTitleEn", "footerHousesTitleAr"],
                  ["Client care heading", "footerCareTitleEn", "footerCareTitleAr"],
                ] as const).map(([label, enKey, arKey]) => (
                  <div key={enKey} className="space-y-2">
                    <label className="block text-neutral-500 dark:text-neutral-400">{label} (EN)</label>
                    <input type="text" value={storeSettings[enKey]} onChange={(e) => setStoreSettings({ ...storeSettings, [enKey]: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                    <label className="block text-neutral-500 dark:text-neutral-400">{label} (AR)</label>
                    <input type="text" dir="rtl" value={storeSettings[arKey]} onChange={(e) => setStoreSettings({ ...storeSettings, [arKey]: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Copyright text (English)</label>
                  <input type="text" value={storeSettings.footerCopyrightEn} onChange={(e) => setStoreSettings({ ...storeSettings, footerCopyrightEn: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                </div>
                <div>
                  <label className="block text-neutral-500 dark:text-neutral-400 mb-1">Copyright text (Arabic)</label>
                  <input type="text" dir="rtl" value={storeSettings.footerCopyrightAr} onChange={(e) => setStoreSettings({ ...storeSettings, footerCopyrightAr: e.target.value })} className="w-full bg-white dark:bg-black border border-neutral-300 dark:border-neutral-800 text-neutral-900 dark:text-white p-2.5 rounded" />
                </div>
              </div>
            </div>

            {/* Save Button */}
            <div className="flex items-center justify-between p-4 bg-slate-900 border border-neutral-200 dark:border-neutral-800 rounded">
              <span className="text-xs text-neutral-500 dark:text-neutral-400">Updates are saved to persistent local state and syncable across sessions.</span>
              <button
                type="submit"
                disabled={isSavingSettings}
                className="px-6 py-2.5 bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200 text-white text-xs font-semibold rounded flex items-center gap-2 transition-colors shadow-lg disabled:opacity-50"
              >
                {isSavingSettings ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Syncing All Settings...</span>
                  </>
                ) : (
                  <>
                    <Save size={16} />
                    <span>Save & Sync All Settings</span>
                  </>
                )}
              </button>
            </div>
          </form>
          </div>
        )}

        {/* 11.5 MARKETING, PROMOTIONS & LOYALTY REWARDS */}
        {activeTab === "marketing" && (
          <MarketingPromotionsTab
            authHeaders={{
              ...(authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : {}),
            }}
            onNotification={(msg, type) => {
              addToast(
                type === "error" ? "system" : "order",
                type === "error" ? "Marketing Alert" : "Marketing Action",
                msg
              );
            }}
          />
        )}

        {/* 12. SECURITY & AUDIT */}
        {activeTab === "audit" && (
          <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-950 p-4 sm:p-6 space-y-4 rounded-lg shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-neutral-200 dark:border-neutral-800">
              <div>
                <h3 className="font-serif text-xl font-light text-neutral-900 dark:text-white">Immutable Administrative Audit Log</h3>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">All administrative operations, creations, and transitions are tracked here.</p>
              </div>
              <span className="self-start sm:self-auto px-2.5 py-1 bg-neutral-100 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 text-neutral-700 dark:text-neutral-300 font-mono text-xs rounded">
                {auditLogs.length} Events Logged
              </span>
            </div>
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800 text-xs font-mono">
              {auditLogs.length === 0 ? (
                <div className="py-8 text-center text-neutral-500 font-sans text-xs">
                  No administrative actions recorded in current session. Operations like product edits, status updates, and order dispatches will appear here.
                </div>
              ) : (
                auditLogs.map((log, idx) => (
                  <div key={idx} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 text-neutral-700 dark:text-neutral-300">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-purple-600 dark:text-purple-400 font-bold">{log.action}</span>
                      <span className="text-neutral-500 dark:text-neutral-400">[{log.res}]</span>
                    </div>
                    <div className="flex items-center gap-3 text-neutral-500 dark:text-neutral-400 text-xs">
                      <span className="font-medium text-neutral-700 dark:text-neutral-300">{log.user}</span>
                      <span>•</span>
                      <span>{log.time}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </main>

      {/* LIVE TOAST NOTIFICATIONS */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto p-4 bg-white dark:bg-black text-neutral-900 dark:text-white border border-neutral-300 dark:border-neutral-700 rounded-lg shadow-2xl flex items-start gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            <div className="p-1.5 rounded-full bg-neutral-100 dark:bg-neutral-900 shrink-0 mt-0.5">
              {t.type === "cancel" ? (
                <AlertTriangle size={15} className="text-rose-500" />
              ) : t.type === "enquiry" ? (
                <MessageSquare size={15} className="text-blue-500" />
              ) : t.type === "system" ? (
                <CheckCircle2 size={15} className="text-emerald-500" />
              ) : (
                <ShoppingBag size={15} className="text-emerald-500" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-xs">{t.title}</span>
                <span className="text-xs text-neutral-500 dark:text-neutral-400 font-mono">{t.time}</span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 mt-0.5 line-clamp-2">{t.message}</p>
            </div>
            <button
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-neutral-400 hover:text-black dark:hover:text-white p-1"
            >
              <X size={12} />
            </button>
          </div>
        ))}
      </div>

      {/* PRO SEO MODALS */}
      <CollectionModal
        isOpen={showCollectionModal}
        onClose={() => {
          setShowCollectionModal(false);
          setCollectionToEdit(null);
        }}
        collectionToEdit={collectionToEdit}
        currentOverride={
          collectionToEdit?.id ? designConfigState.collectionOverrides?.[collectionToEdit.id] || null : null
        }
        onSave={async (payload) => {
          await handleSaveCollection(payload);
          const refreshed = await fetch("/api/v1/design-config", { cache: "no-store" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null);
          if (refreshed?.success && refreshed?.data) {
            setDesignConfigState(refreshed.data);
          }
        }}
        allProducts={products}
      />

      <BulkCsvModal
        isOpen={showCsvModal}
        onClose={() => setShowCsvModal(false)}
        existingBrands={brands}
        existingNotes={notes}
        existingProducts={products}
        onImportSuccess={handleBulkCsvImportSuccess}
      />

      <BrandModal
        isOpen={showBrandModal}
        onClose={() => {
          setShowBrandModal(false);
          setBrandToEdit(null);
        }}
        brandToEdit={brandToEdit}
        onSave={handleSaveBrand}
      />

      <NoteModal
        isOpen={showNoteModal}
        onClose={() => {
          setShowNoteModal(false);
          setNoteToEdit(null);
        }}
        noteToEdit={noteToEdit}
        onSave={handleSaveNoteModal}
      />

      <TagModal
        isOpen={showTagModal}
        onClose={() => {
          setShowTagModal(false);
          setEditingTag(null);
        }}
        tagToEdit={editingTag}
        onSave={handleSaveTag}
      />

      <ScentProfileModal
        isOpen={showScentProfileModal}
        onClose={() => {
          setShowScentProfileModal(false);
          setScentProfileToEdit(null);
        }}
        profileToEdit={scentProfileToEdit}
        onSave={handleSaveScentProfile}
      />

      <ScentFamilyModal
        isOpen={showScentFamilyModal}
        onClose={() => {
          setShowScentFamilyModal(false);
          setScentFamilyToEdit(null);
        }}
        familyToEdit={scentFamilyToEdit}
        allFamilies={scentFamilies}
        onSave={handleSaveScentFamily}
        authHeaders={authSession?.token ? { Authorization: `Bearer ${authSession.token}` } : undefined}
      />

      <BulkScentProfileModal
        isOpen={showBulkScentModal}
        onClose={() => setShowBulkScentModal(false)}
        selectedProductIds={selectedProductIds}
        selectedProductNames={products
          .filter((p) => selectedProductIds.includes(p.id))
          .map((p) => p.name)}
        allProfiles={scentProfiles}
        onApply={handleBulkAssignScentProfiles}
      />

      <OrderDetailModal
        isOpen={showOrderDetailModal}
        order={selectedOrderForDetail}
        onClose={() => {
          setShowOrderDetailModal(false);
          setSelectedOrderForDetail(null);
        }}
        onUpdateStatus={updateOrderStatus}
        onResendNotification={handleResendNotification}
        onOrderRefunded={(orderId, refundData) => {
          const nextOrderStatus = refundData?.status === "REFUND_PENDING" ? undefined : refundData?.newOrderStatus;
          if (nextOrderStatus) {
            setOrders((prev) =>
              prev.map((ord) => (ord.id === orderId ? { ...ord, status: nextOrderStatus } : ord))
            );
          }
          refreshReturnsList();
          addToast(
            "order",
            "Refund Resolution Updated",
            refundData?.action === "STORE_CREDIT"
              ? `Store credit voucher issued: ${refundData?.voucherCode || ""}`
              : refundData?.status === "REFUND_PENDING"
                ? "Refund initiated; awaiting gateway webhook confirmation"
                : "Payment refund recorded in ledger"
          );
        }}
      />

      {/* ORDER STATUS UPDATE CONFIRMATION MODAL */}
      {pendingStatusChange && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-status-title"
          onClick={() => !pendingStatusChange.submitting && setPendingStatusChange(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-xl shadow-2xl p-5 sm:p-6 space-y-4 text-xs font-sans"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 id="confirm-status-title" className="font-serif text-lg font-semibold text-neutral-900 dark:text-white">
                Confirm Order Status Change
              </h3>
              <p className="text-neutral-600 dark:text-neutral-400">
                Order <strong className="font-mono text-neutral-900 dark:text-white">{pendingStatusChange.order.number}</strong>
                {pendingStatusChange.order.customer ? ` · ${pendingStatusChange.order.customer}` : ""}
              </p>
            </div>

            <div className="flex items-center justify-center gap-3 p-3 rounded-lg bg-neutral-50 dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 font-mono">
              <span className="px-2.5 py-1 rounded bg-white dark:bg-neutral-950 border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 font-semibold">
                {pendingStatusChange.order.status}
              </span>
              <span className="text-neutral-400">→</span>
              <span className={`px-2.5 py-1 rounded font-semibold border ${
                pendingStatusChange.nextStatus === "CANCELLED"
                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/30"
                  : pendingStatusChange.nextStatus === "DELIVERED"
                    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30"
                    : "bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 border-neutral-900 dark:border-white"
              }`}>
                {pendingStatusChange.nextStatus}
              </span>
            </div>

            {pendingStatusChange.nextStatus === "CANCELLED" && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300">
                Unshipped reserved stock will be released and the customer will be notified by email. Captured payments will remain flagged for refund.
              </div>
            )}

            {pendingStatusChange.nextStatus === "SHIPPED" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="block font-medium text-neutral-700 dark:text-neutral-300">Carrier</span>
                  <select
                    value={pendingStatusChange.carrier}
                    onChange={(e) => setPendingStatusChange((prev) => prev ? { ...prev, carrier: e.target.value } : prev)}
                    className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white"
                  >
                    <option value="DHL_EXPRESS">DHL Express</option>
                    <option value="ARAMEX">Aramex</option>
                    <option value="SMSA">SMSA</option>
                    <option value="FETCHR">Fetchr</option>
                    <option value="EMIRATES_POST">Emirates Post</option>
                    <option value="LOCAL_COURIER">Local Courier</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block font-medium text-neutral-700 dark:text-neutral-300">Tracking Number</span>
                  <input
                    type="text"
                    value={pendingStatusChange.trackingNumber}
                    onChange={(e) => setPendingStatusChange((prev) => prev ? { ...prev, trackingNumber: e.target.value } : prev)}
                    placeholder="Optional tracking ref"
                    className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white"
                  />
                </label>
              </div>
            )}

            <label className="block space-y-1">
              <span className="block font-medium text-neutral-700 dark:text-neutral-300">
                {pendingStatusChange.nextStatus === "CANCELLED" ? "Cancellation Reason (recommended)" : "Note / Reason (optional)"}
              </span>
              <input
                type="text"
                value={pendingStatusChange.reason}
                onChange={(e) => setPendingStatusChange((prev) => prev ? { ...prev, reason: e.target.value } : prev)}
                placeholder="Add context for audit log and customer email..."
                className="w-full px-3 py-2 rounded border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white"
              />
            </label>

            {pendingStatusChange.error && (
              <div role="alert" className="p-2.5 rounded border border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300">
                {pendingStatusChange.error}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={pendingStatusChange.submitting}
                onClick={() => setPendingStatusChange(null)}
                className="px-4 py-2 rounded-lg border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-900 font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pendingStatusChange.submitting}
                onClick={async () => {
                  const current = pendingStatusChange;
                  setPendingStatusChange({ ...current, submitting: true, error: null });
                  try {
                    await updateOrderStatus(
                      current.order.id,
                      current.nextStatus,
                      current.nextStatus === "SHIPPED" ? current.trackingNumber : undefined,
                      current.nextStatus === "SHIPPED" ? current.carrier : undefined,
                      current.reason.trim() || undefined,
                    );
                    setPendingStatusChange(null);
                  } catch (err: any) {
                    setPendingStatusChange({
                      ...current,
                      submitting: false,
                      error: err instanceof Error ? err.message : "Could not update order status.",
                    });
                  }
                }}
                className={`px-4 py-2 rounded-lg font-semibold text-white disabled:opacity-50 ${
                  pendingStatusChange.nextStatus === "CANCELLED"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-black hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                }`}
              >
                {pendingStatusChange.submitting ? "Updating…" : `Confirm ${pendingStatusChange.nextStatus}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GLOBAL DELETE CONFIRMATION DIALOG MODAL (SAFETY & ERROR FALLBACK) */}
      {deleteConfirm.isOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
          <div
            className="w-full max-w-md bg-white dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="p-2.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-white">
                  Confirm {deleteConfirm.itemType} Deletion
                </h3>
                <p className="text-xs text-neutral-600 dark:text-neutral-400 leading-relaxed">
                  Are you sure you want to delete <span className="font-semibold text-neutral-900 dark:text-white">"{deleteConfirm.itemName}"</span>? This will permanently delete the record from the database.
                </p>
                {deleteConfirm.warning && (
                  <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-500/10 p-2 rounded border border-amber-500/20 mt-2">
                    {deleteConfirm.warning}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-neutral-200 dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setDeleteConfirm((prev) => ({ ...prev, isOpen: false }))}
                disabled={deleteConfirm.isDeleting}
                className="px-4 py-2 text-xs font-medium border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={deleteConfirm.onConfirm}
                disabled={deleteConfirm.isDeleting}
                className="px-4 py-2 text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-md shadow-rose-600/20"
              >
                {deleteConfirm.isDeleting ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Deleting from Database...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={13} />
                    <span>Delete Permanently</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
