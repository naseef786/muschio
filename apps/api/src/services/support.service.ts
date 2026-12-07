import crypto from "node:crypto";
import { Prisma, SupportConversationStatus } from "@prisma/client";
import { prisma } from "../prisma";
import { ApiError } from "../middleware/error-handler";

const MAX_MESSAGE_CHARS = 2000;
const MAX_SUBJECT_CHARS = 160;
const rateLimitWindow = new Map<string, number[]>();

function hashGuestToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function constantTimeTokenMatch(token: string, expectedHash?: string | null): boolean {
  if (!token || !expectedHash) return false;
  const actual = Buffer.from(hashGuestToken(token), "utf8");
  const expected = Buffer.from(expectedHash, "utf8");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function checkRateLimit(bucketKey: string, limit = 25, windowMs = 60_000) {
  const now = Date.now();
  const timestamps = (rateLimitWindow.get(bucketKey) || []).filter((ts) => now - ts < windowMs);
  if (timestamps.length >= limit) {
    throw new ApiError(429, "RATE_LIMITED", "Too many support requests. Please wait a moment before sending another message.");
  }
  timestamps.push(now);
  rateLimitWindow.set(bucketKey, timestamps);
}

export class SupportService {
  /**
   * Real staff availability backed by persisted admin configuration.
   */
  static async getAvailability() {
    const latest = await prisma.businessEvent.findFirst({
      where: { aggregateType: "SUPPORT_CONFIG", aggregateId: "availability" },
      orderBy: { createdAt: "desc" },
    });
    const payload = (latest?.payload && typeof latest.payload === "object")
      ? (latest.payload as { online?: boolean; updatedAt?: string; updatedByName?: string })
      : null;

    return {
      online: Boolean(payload?.online),
      updatedAt: payload?.updatedAt || latest?.createdAt?.toISOString() || null,
      updatedByName: payload?.updatedByName || null,
    };
  }

  static async setAvailability(params: { online: boolean; adminId: string; adminName: string }) {
    const updatedAt = new Date().toISOString();
    await prisma.businessEvent.create({
      data: {
        eventName: "SUPPORT_AVAILABILITY_UPDATED",
        aggregateType: "SUPPORT_CONFIG",
        aggregateId: "availability",
        payload: {
          online: Boolean(params.online),
          updatedAt,
          updatedById: params.adminId,
          updatedByName: params.adminName,
        },
      },
    });
    await prisma.auditLog.create({
      data: {
        adminUserId: params.adminId,
        action: "SUPPORT_AVAILABILITY_UPDATED",
        resourceType: "SUPPORT",
        resourceId: "availability",
        diff: { online: Boolean(params.online) },
      },
    }).catch(() => null);
    return { online: Boolean(params.online), updatedAt, updatedByName: params.adminName };
  }

  /**
   * Customer starts or continues a human support conversation.
   * Never generates AI or simulated human replies.
   */
  static async startConversation(params: {
    customerId?: string | null;
    guestName?: string;
    guestEmail?: string;
    guestContactVerify?: string;
    guestToken?: string;
    orderNumber?: string;
    returnRequestId?: string;
    ownershipVerifiedByGrant?: boolean;
    subject?: string;
    message: string;
    clientMessageId?: string;
    ip?: string;
  }) {
    const body = String(params.message || "").trim();
    if (!body) throw new ApiError(400, "EMPTY_MESSAGE", "Please enter a message for our support team.");
    if (body.length > MAX_MESSAGE_CHARS) {
      throw new ApiError(400, "MESSAGE_TOO_LONG", `Message cannot exceed ${MAX_MESSAGE_CHARS} characters.`);
    }

    let verifiedCustomerId: string | null = null;
    let senderName = String(params.guestName || "").trim();
    let senderEmail = String(params.guestEmail || "").trim().toLowerCase();
    if (params.customerId) {
      const cust = await prisma.customer.findUnique({
        where: { id: params.customerId },
        select: { id: true, firstName: true, lastName: true, email: true },
      });
      if (cust) {
        verifiedCustomerId = cust.id;
        senderName = `${cust.firstName || ""} ${cust.lastName || ""}`.trim() || cust.email;
        senderEmail = cust.email;
      }
    }
    if (!senderName) senderName = "Customer";

    checkRateLimit(`start:${verifiedCustomerId || params.ip || "anon"}`, 12, 60_000);

    let linkedOrder: { id: string; orderNumber: string; customerId: string | null } | null = null;
    if (params.orderNumber?.trim()) {
      const orderRef = params.orderNumber.trim();
      const found = await prisma.order.findUnique({
        where: { orderNumber: orderRef },
        select: { id: true, orderNumber: true, customerId: true },
      });
      if (!found) {
        throw new ApiError(404, "ORDER_NOT_FOUND", "Referenced order was not found.");
      }

      const isSignedInOwner = Boolean(verifiedCustomerId && found.customerId === verifiedCustomerId);

      if (!isSignedInOwner && !params.ownershipVerifiedByGrant) {
        throw new ApiError(
          403,
          "ORDER_ACCESS_DENIED",
          "Order ownership verification is required before linking an order to support.",
        );
      }
      linkedOrder = {
        id: found.id,
        orderNumber: found.orderNumber,
        customerId: found.customerId,
      };
    }

    let linkedReturnRequestId: string | null = null;
    if (params.returnRequestId) {
      const returnRequest = await prisma.returnRequest.findUnique({
        where: { id: params.returnRequestId },
        select: { id: true, orderId: true },
      });
      if (!returnRequest || !linkedOrder || returnRequest.orderId !== linkedOrder.id) {
        throw new ApiError(
          403,
          "RETURN_ACCESS_DENIED",
          "A return can only be linked after its order ownership has been verified.",
        );
      }
      linkedReturnRequestId = returnRequest.id;
    }

    // Generate or reuse secure unguessable guest session token
    let issuedGuestToken: string | undefined;
    let guestTokenHash: string | null = null;
    if (!verifiedCustomerId) {
      const rawToken = params.guestToken?.trim() || crypto.randomBytes(24).toString("hex");
      issuedGuestToken = rawToken;
      guestTokenHash = hashGuestToken(rawToken);
    }

    const code = `SUP-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const subject = String(
      params.subject ||
        (linkedOrder ? `Order ${linkedOrder.orderNumber} Support` : "Customer Support Request"),
    )
      .trim()
      .slice(0, MAX_SUBJECT_CHARS);

    const availability = await this.getAvailability();

    const conversation = await prisma.$transaction(async (tx) => {
      const conv = await tx.supportConversation.create({
        data: {
          conversationCode: code,
          customerId: verifiedCustomerId,
          guestName: verifiedCustomerId ? null : senderName,
          guestEmail: verifiedCustomerId ? null : (senderEmail || null),
          guestSessionTokenHash: guestTokenHash,
          orderId: linkedOrder?.id || null,
          orderNumber: linkedOrder?.orderNumber || null,
          returnRequestId: linkedReturnRequestId,
          subject,
          status: "OPEN",
          unreadForCustomer: availability.online ? 0 : 1,
          unreadForAdmin: 1,
          lastMessageAt: new Date(),
        },
      });

      await tx.supportMessage.create({
        data: {
          conversationId: conv.id,
          senderType: "CUSTOMER",
          senderId: params.customerId || null,
          senderName,
          body,
          isInternal: false,
          clientMessageId: params.clientMessageId || null,
        },
      });

      // Explicit system acknowledgment ONLY when offline; clearly labeled as a system receipt, never a human reply
      if (!availability.online) {
        await tx.supportMessage.create({
          data: {
            conversationId: conv.id,
            senderType: "SYSTEM",
            senderId: null,
            senderName: "System Acknowledgment",
            body: "System acknowledgment: Our support team is currently offline. Your message is saved here and a human specialist will reply directly in this conversation.",
            isInternal: false,
          },
        });
      }

      return tx.supportConversation.findUnique({
        where: { id: conv.id },
        include: {
          messages: {
            where: { isInternal: false },
            orderBy: { createdAt: "asc" },
          },
        },
      });
    }, { maxWait: 15000, timeout: 45000 });

    return {
      conversation: this.serializeForCustomer(conversation!),
      guestToken: issuedGuestToken,
    };
  }

  private static serializeForCustomer(conv: any) {
    return {
      id: conv.id,
      conversationCode: conv.conversationCode,
      orderNumber: conv.orderNumber || null,
      returnRequestId: conv.returnRequestId || null,
      subject: conv.subject,
      status: conv.status,
      assignedAdminName: conv.assignedAdminName || null,
      unreadForCustomer: conv.unreadForCustomer || 0,
      lastMessageAt: conv.lastMessageAt?.toISOString?.() || conv.lastMessageAt,
      resolvedAt: conv.resolvedAt?.toISOString?.() || conv.resolvedAt || null,
      createdAt: conv.createdAt?.toISOString?.() || conv.createdAt,
      messages: (conv.messages || [])
        .filter((m: any) => !m.isInternal)
        .map((m: any) => ({
          id: m.id,
          senderType: m.senderType,
          senderName: m.senderName,
          body: m.body,
          createdAt: m.createdAt?.toISOString?.() || m.createdAt,
        })),
    };
  }

  private static async assertCustomerOwnership(
    conversationId: string,
    auth: { customerId?: string | null; guestToken?: string | null },
  ) {
    const conv = await prisma.supportConversation.findUnique({
      where: { id: conversationId },
    });
    if (!conv) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");

    const signedInMatch = Boolean(auth.customerId && conv.customerId && auth.customerId === conv.customerId);
    const guestMatch = Boolean(auth.guestToken && constantTimeTokenMatch(auth.guestToken, conv.guestSessionTokenHash));

    if (!signedInMatch && !guestMatch) {
      throw new ApiError(403, "FORBIDDEN", "You do not have permission to access this conversation");
    }
    return conv;
  }

  static async listCustomerConversations(auth: { customerId?: string | null; guestToken?: string | null }) {
    const orFilters: Prisma.SupportConversationWhereInput[] = [];
    if (auth.customerId) {
      orFilters.push({ customerId: auth.customerId });
    }
    if (auth.guestToken) {
      orFilters.push({ guestSessionTokenHash: hashGuestToken(auth.guestToken) });
    }
    if (orFilters.length === 0) return [];

    const rows = await prisma.supportConversation.findMany({
      where: { OR: orFilters },
      orderBy: { lastMessageAt: "desc" },
      take: 30,
      include: {
        messages: {
          where: { isInternal: false },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
    return rows.map((r) => this.serializeForCustomer(r));
  }

  static async getCustomerConversation(params: {
    conversationId: string;
    customerId?: string | null;
    guestToken?: string | null;
    after?: string;
    markRead?: boolean;
  }) {
    await this.assertCustomerOwnership(params.conversationId, {
      customerId: params.customerId,
      guestToken: params.guestToken,
    });

    const afterDate = params.after ? new Date(params.after) : null;
    const msgWhere: Prisma.SupportMessageWhereInput = {
      isInternal: false,
      ...(afterDate && !Number.isNaN(afterDate.getTime()) ? { createdAt: { gt: afterDate } } : {}),
    };

    if (params.markRead) {
      await prisma.supportConversation.update({
        where: { id: params.conversationId },
        data: { unreadForCustomer: 0 },
      }).catch(() => null);
    }

    const conv = await prisma.supportConversation.findUnique({
      where: { id: params.conversationId },
      include: {
        messages: {
          where: msgWhere,
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!conv) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");
    return this.serializeForCustomer(conv);
  }

  static async sendCustomerMessage(params: {
    conversationId: string;
    customerId?: string | null;
    guestToken?: string | null;
    body: string;
    clientMessageId?: string;
    ip?: string;
  }) {
    const cleanBody = String(params.body || "").trim();
    if (!cleanBody) throw new ApiError(400, "EMPTY_MESSAGE", "Message cannot be empty");
    if (cleanBody.length > MAX_MESSAGE_CHARS) {
      throw new ApiError(400, "MESSAGE_TOO_LONG", `Message cannot exceed ${MAX_MESSAGE_CHARS} characters.`);
    }

    const conv = await this.assertCustomerOwnership(params.conversationId, {
      customerId: params.customerId,
      guestToken: params.guestToken,
    });
    checkRateLimit(`msg:${conv.id}:${params.ip || "client"}`, 30, 60_000);

    // Deduplicate retries cleanly on clientMessageId
    if (params.clientMessageId) {
      const existingMsg = await prisma.supportMessage.findUnique({
        where: {
          conversationId_clientMessageId: {
            conversationId: conv.id,
            clientMessageId: params.clientMessageId,
          },
        },
      });
      if (existingMsg) {
        const refreshed = await this.getCustomerConversation({
          conversationId: conv.id,
          customerId: params.customerId,
          guestToken: params.guestToken,
        });
        return { message: existingMsg, conversation: refreshed, deduplicated: true };
      }
    }

    let senderName = conv.guestName || "Customer";
    if (params.customerId) {
      const c = await prisma.customer.findUnique({
        where: { id: params.customerId },
        select: { firstName: true, lastName: true, email: true },
      });
      if (c) senderName = `${c.firstName || ""} ${c.lastName || ""}`.trim() || c.email;
    }

    const result = await prisma.$transaction(async (tx) => {
      const msg = await tx.supportMessage.create({
        data: {
          conversationId: conv.id,
          senderType: "CUSTOMER",
          senderId: params.customerId || null,
          senderName,
          body: cleanBody,
          isInternal: false,
          clientMessageId: params.clientMessageId || null,
        },
      });

      await tx.supportConversation.update({
        where: { id: conv.id },
        data: {
          status: "OPEN",
          resolvedAt: null,
          unreadForAdmin: { increment: 1 },
          lastMessageAt: new Date(),
        },
      });

      return msg;
    }, { maxWait: 15000, timeout: 45000 });

    const refreshed = await this.getCustomerConversation({
      conversationId: conv.id,
      customerId: params.customerId,
      guestToken: params.guestToken,
    });
    return { message: result, conversation: refreshed, deduplicated: false };
  }

  static async customerReopenConversation(params: {
    conversationId: string;
    customerId?: string | null;
    guestToken?: string | null;
  }) {
    await this.assertCustomerOwnership(params.conversationId, {
      customerId: params.customerId,
      guestToken: params.guestToken,
    });

    await prisma.supportConversation.update({
      where: { id: params.conversationId },
      data: { status: "OPEN", resolvedAt: null },
    });

    return this.getCustomerConversation({
      conversationId: params.conversationId,
      customerId: params.customerId,
      guestToken: params.guestToken,
    });
  }

  // ─── ADMIN STAFF INBOX ──────────────────────────────────────

  static async adminListConversations(filters?: { status?: string; search?: string }) {
    const where: Prisma.SupportConversationWhereInput = {};
    if (filters?.status === "OPEN" || filters?.status === "RESOLVED") {
      where.status = filters.status as SupportConversationStatus;
    }
    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { conversationCode: { contains: q, mode: "insensitive" } },
        { subject: { contains: q, mode: "insensitive" } },
        { orderNumber: { contains: q, mode: "insensitive" } },
        { guestName: { contains: q, mode: "insensitive" } },
        { guestEmail: { contains: q, mode: "insensitive" } },
        { customer: { email: { contains: q, mode: "insensitive" } } },
        { customer: { firstName: { contains: q, mode: "insensitive" } } },
      ];
    }

    const conversations = await prisma.supportConversation.findMany({
      where,
      orderBy: [{ status: "asc" }, { lastMessageAt: "desc" }],
      take: 100,
      include: {
        customer: {
          select: { id: true, email: true, firstName: true, lastName: true, phone: true },
        },
        order: {
          select: { id: true, orderNumber: true, status: true, totalAmount: true, currency: true },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    return conversations.map((c) => ({
      id: c.id,
      conversationCode: c.conversationCode,
      subject: c.subject,
      status: c.status,
      orderId: c.orderId,
      orderNumber: c.orderNumber,
      returnRequestId: c.returnRequestId,
      customer: c.customer,
      guestName: c.guestName,
      guestEmail: c.guestEmail,
      assignedAdminId: c.assignedAdminId,
      assignedAdminName: c.assignedAdminName,
      unreadForAdmin: c.unreadForAdmin,
      unreadForCustomer: c.unreadForCustomer,
      lastMessageAt: c.lastMessageAt.toISOString(),
      createdAt: c.createdAt.toISOString(),
      order: c.order ? { ...c.order, totalAmount: Number(c.order.totalAmount) } : null,
      lastMessage: c.messages[0]
        ? {
            senderType: c.messages[0].senderType,
            senderName: c.messages[0].senderName,
            body: c.messages[0].body,
            isInternal: c.messages[0].isInternal,
            createdAt: c.messages[0].createdAt.toISOString(),
          }
        : null,
    }));
  }

  static async adminGetConversation(conversationId: string, markRead = true) {
    if (markRead) {
      await prisma.supportConversation.update({
        where: { id: conversationId },
        data: { unreadForAdmin: 0 },
      }).catch(() => null);
    }

    const conv = await prisma.supportConversation.findUnique({
      where: { id: conversationId },
      include: {
        customer: {
          select: { id: true, email: true, firstName: true, lastName: true, phone: true },
        },
        order: {
          include: {
            payments: { orderBy: { createdAt: "desc" } },
            returnRequests: { orderBy: { createdAt: "desc" } },
            fulfillments: { include: { shipments: true } },
          },
        },
        messages: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!conv) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");

    const staffList = await prisma.adminUser.findMany({
      where: { isActive: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    });

    return {
      ...conv,
      lastMessageAt: conv.lastMessageAt.toISOString(),
      resolvedAt: conv.resolvedAt?.toISOString() || null,
      createdAt: conv.createdAt.toISOString(),
      messages: conv.messages.map((m) => ({
        ...m,
        createdAt: m.createdAt.toISOString(),
      })),
      staffList,
    };
  }

  static async adminSendMessage(params: {
    conversationId: string;
    adminId: string;
    adminName: string;
    body: string;
    isInternal?: boolean;
    clientMessageId?: string;
  }) {
    const cleanBody = String(params.body || "").trim();
    if (!cleanBody) throw new ApiError(400, "EMPTY_MESSAGE", "Reply message cannot be empty");
    if (cleanBody.length > MAX_MESSAGE_CHARS) {
      throw new ApiError(400, "MESSAGE_TOO_LONG", `Message cannot exceed ${MAX_MESSAGE_CHARS} characters.`);
    }

    const conv = await prisma.supportConversation.findUnique({ where: { id: params.conversationId } });
    if (!conv) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");

    const isInternal = Boolean(params.isInternal);
    if (params.clientMessageId) {
      const existing = await prisma.supportMessage.findUnique({
        where: {
          conversationId_clientMessageId: {
            conversationId: conv.id,
            clientMessageId: params.clientMessageId,
          },
        },
      });
      if (existing) {
        return this.adminGetConversation(conv.id, false);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.supportMessage.create({
        data: {
          conversationId: conv.id,
          senderType: "ADMIN",
          senderId: params.adminId,
          senderName: params.adminName,
          body: cleanBody,
          isInternal,
          clientMessageId: params.clientMessageId || null,
        },
      });

      await tx.supportConversation.update({
        where: { id: conv.id },
        data: {
          unreadForAdmin: 0,
          ...(isInternal ? {} : { unreadForCustomer: { increment: 1 } }),
          lastMessageAt: new Date(),
          ...(conv.assignedAdminId ? {} : { assignedAdminId: params.adminId, assignedAdminName: params.adminName }),
        },
      });

      await tx.auditLog.create({
        data: {
          adminUserId: params.adminId,
          action: isInternal ? "SUPPORT_INTERNAL_NOTE" : "SUPPORT_HUMAN_REPLY",
          resourceType: "SUPPORT",
          resourceId: conv.id,
          diff: { isInternal, preview: cleanBody.slice(0, 100) },
        },
      }).catch(() => null);
    }, { maxWait: 15000, timeout: 45000 });

    return this.adminGetConversation(conv.id, false);
  }

  static async adminUpdateConversation(params: {
    conversationId: string;
    adminId: string;
    status?: SupportConversationStatus;
    assignedAdminId?: string | null;
    orderNumber?: string | null;
  }) {
    const conv = await prisma.supportConversation.findUnique({ where: { id: params.conversationId } });
    if (!conv) throw new ApiError(404, "CONVERSATION_NOT_FOUND", "Conversation not found");

    const data: Prisma.SupportConversationUpdateInput = {};
    if (params.status === "OPEN" || params.status === "RESOLVED") {
      data.status = params.status;
      data.resolvedAt = params.status === "RESOLVED" ? new Date() : null;
    }

    if (params.assignedAdminId !== undefined) {
      if (!params.assignedAdminId) {
        data.assignedAdmin = { disconnect: true };
        data.assignedAdminName = null;
      } else {
        const staff = await prisma.adminUser.findUnique({
          where: { id: params.assignedAdminId },
          select: { id: true, name: true },
        });
        if (!staff) throw new ApiError(404, "STAFF_NOT_FOUND", "Staff member not found");
        data.assignedAdmin = { connect: { id: staff.id } };
        data.assignedAdminName = staff.name;
      }
    }

    if (params.orderNumber !== undefined) {
      if (!params.orderNumber) {
        data.order = { disconnect: true };
        data.orderNumber = null;
      } else {
        const ord = await prisma.order.findUnique({
          where: { orderNumber: params.orderNumber.trim() },
          select: { id: true, orderNumber: true },
        });
        if (!ord) throw new ApiError(404, "ORDER_NOT_FOUND", "Order not found");
        data.order = { connect: { id: ord.id } };
        data.orderNumber = ord.orderNumber;
      }
    }

    await prisma.supportConversation.update({
      where: { id: conv.id },
      data,
    });

    await prisma.auditLog.create({
      data: {
        adminUserId: params.adminId,
        action: "SUPPORT_CONVERSATION_UPDATED",
        resourceType: "SUPPORT",
        resourceId: conv.id,
        diff: {
          status: params.status,
          assignedAdminId: params.assignedAdminId,
          orderNumber: params.orderNumber,
        },
      },
    }).catch(() => null);

    return this.adminGetConversation(conv.id, false);
  }
}
