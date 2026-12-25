import type { MaintenanceStatus } from "@muschio/types";
import { prisma } from "../prisma";
import { applicationEnvironment } from "../config/runtime-env";

const AGGREGATE_ID = "maintenance_mode";
const STATUS_CACHE_MS = process.env.NODE_ENV === "test" ? 0 : 5000;
let cachedStatus: { value: MaintenanceStatus; expiresAt: number } | null = null;
let pendingStatus: Promise<MaintenanceStatus> | null = null;
let cacheVersion = 0;

export class MaintenanceService {
  static async getStatus(): Promise<MaintenanceStatus> {
    if (cachedStatus && Date.now() < cachedStatus.expiresAt) return cachedStatus.value;
    if (pendingStatus) return pendingStatus;
    const version = cacheVersion;
    const pending = this.readStatus();
    pendingStatus = pending;
    try {
      const value = await pending;
      if (version === cacheVersion) cachedStatus = { value, expiresAt: Date.now() + STATUS_CACHE_MS };
      return value;
    } finally {
      if (pendingStatus === pending) pendingStatus = null;
    }
  }

  private static async readStatus(): Promise<MaintenanceStatus> {
    const protectLiveShop = applicationEnvironment() === "production";

    try {
      const event = await prisma.businessEvent.findFirst({
        where: { aggregateType: "SYSTEM", aggregateId: AGGREGATE_ID },
        orderBy: { createdAt: "desc" },
        select: { payload: true },
      });
      const manualEnabled = Boolean(
        event?.payload && typeof event.payload === "object" &&
        !Array.isArray(event.payload) && event.payload.enabled === true,
      );

      if (manualEnabled) {
        return { enabled: true, manualEnabled: true, reason: "manual" };
      }

      if (protectLiveShop) {
        const publishedProduct = await prisma.product.findFirst({
          where: { isPublished: true },
          select: { id: true },
        });
        if (!publishedProduct) {
          return { enabled: true, manualEnabled: false, reason: "catalog_empty" };
        }
      }

      return { enabled: false, manualEnabled: false, reason: null };
    } catch {
      // A broken production database must never expose a partly working shop.
      return {
        enabled: protectLiveShop,
        manualEnabled: false,
        reason: protectLiveShop ? "database_unavailable" : null,
      };
    }
  }

  static async setManualEnabled(enabled: boolean, adminUserId: string): Promise<MaintenanceStatus> {
    await prisma.$transaction([
      prisma.businessEvent.create({
        data: {
          eventName: "MAINTENANCE_MODE_CHANGED",
          aggregateType: "SYSTEM",
          aggregateId: AGGREGATE_ID,
          payload: { enabled },
        },
      }),
      prisma.auditLog.create({
        data: {
          adminUserId,
          action: "MAINTENANCE_MODE_CHANGED",
          resourceType: "SETTINGS",
          resourceId: AGGREGATE_ID,
          diff: { enabled },
        },
      }),
    ]);
    cacheVersion++;
    cachedStatus = null;
    pendingStatus = null;
    return this.getStatus();
  }
}
