import { prisma } from "../prisma";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ApiError } from "../middleware/error-handler";
import { signingSecret } from "../middleware/storefront-auth";

export class AdminService {
  static async login(
    email: string,
    password: string,
    ipAddress?: string,
    userAgent?: string,
  ) {
    const secret = signingSecret("ADMIN_JWT_SECRET");
    if (typeof email !== "string" || typeof password !== "string")
      throw new ApiError(
        400,
        "INVALID_INPUT",
        "Email and password are required",
      );
    const user = await prisma.adminUser.findUnique({
      where: { email, isActive: true },
    });

    if (!user) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid credentials");
    }

    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid credentials");
    }

    await prisma.adminUser.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        adminUserId: user.id,
        action: "ADMIN_LOGIN",
        resourceType: "AUTH",
        resourceId: user.id,
        ipAddress,
        userAgent,
      },
    });

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        purpose: "admin",
      },
      secret,
      {
        expiresIn: "12h",
        algorithm: "HS256",
        issuer: "muschio-api",
        audience: "muschio-admin",
      },
    );

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    };
  }

  static async verifyToken(token: string) {
    if (!token || typeof token !== "string") return null;
    const secret = signingSecret("ADMIN_JWT_SECRET");
    try {
      const payload = jwt.verify(token, secret, {
        algorithms: ["HS256"],
        issuer: "muschio-api",
        audience: "muschio-admin",
      }) as any;

      if (!payload?.id || payload?.purpose !== "admin") return null;

      // Re-read the administrator so deactivation and role changes take effect immediately.
      const user = await prisma.adminUser.findFirst({
        where: { id: payload.id, isActive: true },
        select: { id: true, email: true, role: true, name: true },
      });

      return user;
    } catch {
      return null;
    }
  }

  static async getAdminCounts() {
    const [productsByPublication, ordersByStatus] = await Promise.all([
      prisma.product.groupBy({ by: ["isPublished"], _count: { _all: true } }),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
    ]);
    const allProducts = productsByPublication.reduce((sum, row) => sum + row._count._all, 0);
    const totalProducts = productsByPublication.find((row) => row.isPublished)?._count._all ?? 0;
    const totalOrders = ordersByStatus.reduce((sum, row) => sum + row._count._all, 0);

    return {
      allProducts,
      totalProducts,
      draftProducts: allProducts - totalProducts,
      totalOrders,
      orderStatusCounts: Object.fromEntries(ordersByStatus.map((row) => [row.status, row._count._all])),
    };
  }

  static async getDashboardMetrics() {
    const [counts, paidOrders, lowStockInventories, recentOrders] = await Promise.all([
      this.getAdminCounts(),
      prisma.order.findMany({
        where: { status: "PAID" },
        select: { totalAmount: true },
      }),
      prisma.inventory.findMany({
        where: {
          sealedQuantity: { lte: 5 },
        },
        include: {
          variant: {
            include: { product: true },
          },
        },
        take: 10,
      }),
      prisma.order.findMany({
        orderBy: { createdAt: "desc" },
        include: { items: true, shippingAddress: true },
        take: 8,
      }),
    ]);

    const totalRevenue = paidOrders.reduce(
      (sum, o) => sum + Number(o.totalAmount),
      0,
    );

    return {
      ...counts,
      totalRevenue,
      lowStockCount: lowStockInventories.length,
      lowStockItems: lowStockInventories,
      recentOrders,
    };
  }

  static async updateOrderStatus(
    orderId: string,
    status: any,
    adminUserId: string,
    opts?: { reason?: string; trackingNumber?: string; carrier?: string; actorLabel?: string },
  ) {
    if (!["FULFILLING", "SHIPPED", "DELIVERED", "CANCELLED"].includes(status)) {
      throw new ApiError(
        400,
        "INVALID_ORDER_TRANSITION",
        "Payment status must be verified by the payment provider",
      );
    }
    const { OrderLifecycleService } = await import("./order-lifecycle.service.js");
    return OrderLifecycleService.adminTransitionOrderStatus({
      orderId,
      status,
      reason: opts?.reason,
      trackingNumber: opts?.trackingNumber,
      carrier: opts?.carrier,
      actor: {
        type: "ADMIN",
        id: adminUserId,
        label: opts?.actorLabel || "Admin",
      },
    });
  }
}
