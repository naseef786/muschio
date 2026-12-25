import { beforeEach, describe, expect, it, vi } from "vitest";
import { MaintenanceModeInputSchema } from "@muschio/types";

const mocks = vi.hoisted(() => ({
  mode: vi.fn(),
  findEvent: vi.fn(),
  findProduct: vi.fn(),
  createEvent: vi.fn(),
  createAudit: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../src/config/runtime-env", () => ({ applicationEnvironment: mocks.mode }));
vi.mock("../src/prisma", () => ({
  prisma: {
    businessEvent: { findFirst: mocks.findEvent, create: mocks.createEvent },
    product: { findFirst: mocks.findProduct },
    auditLog: { create: mocks.createAudit },
    $transaction: mocks.transaction,
  },
}));

import { MaintenanceService } from "../src/services/maintenance.service";

describe("maintenance mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.mode.mockReturnValue("production");
    mocks.findEvent.mockResolvedValue(null);
    mocks.findProduct.mockResolvedValue({ id: "product-1" });
    mocks.createEvent.mockResolvedValue({ id: "event-1" });
    mocks.createAudit.mockResolvedValue({ id: "audit-1" });
    mocks.transaction.mockResolvedValue([]);
  });

  it("keeps a healthy published catalog open", async () => {
    expect(await MaintenanceService.getStatus()).toEqual({ enabled: false, manualEnabled: false, reason: null });
  });

  it("shows maintenance when the production database fails or the catalog is empty", async () => {
    mocks.findEvent.mockRejectedValueOnce(new Error("database unavailable"));
    expect(await MaintenanceService.getStatus()).toEqual({ enabled: true, manualEnabled: false, reason: "database_unavailable" });
    mocks.findProduct.mockResolvedValueOnce(null);
    expect(await MaintenanceService.getStatus()).toEqual({ enabled: true, manualEnabled: false, reason: "catalog_empty" });
  });

  it("honors the manual switch without needing a product lookup", async () => {
    mocks.findEvent.mockResolvedValue({ payload: { enabled: true } });
    expect(await MaintenanceService.getStatus()).toEqual({ enabled: true, manualEnabled: true, reason: "manual" });
    expect(mocks.findProduct).not.toHaveBeenCalled();
  });

  it("does not force maintenance during local database outages", async () => {
    mocks.mode.mockReturnValue("local");
    mocks.findEvent.mockRejectedValue(new Error("local database unavailable"));
    expect(await MaintenanceService.getStatus()).toEqual({ enabled: false, manualEnabled: false, reason: null });
  });

  it("records a manual change and an admin audit entry together", async () => {
    await MaintenanceService.setManualEnabled(true, "admin-1");
    expect(mocks.createEvent).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ payload: { enabled: true } }) }));
    expect(mocks.createAudit).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ adminUserId: "admin-1" }) }));
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });

  it("requires a strict boolean input", () => {
    expect(MaintenanceModeInputSchema.safeParse({ enabled: true }).success).toBe(true);
    expect(MaintenanceModeInputSchema.safeParse({ enabled: "true" }).success).toBe(false);
    expect(MaintenanceModeInputSchema.safeParse({ enabled: true, extra: true }).success).toBe(false);
  });
});
