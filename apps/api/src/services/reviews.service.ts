import { prisma } from "../prisma";
import { Decimal } from "@prisma/client/runtime/library";
import { ReviewStatus } from "@prisma/client";
import { ApiError } from "../middleware/error-handler";

export class ReviewsService {
  /**
   * Submit a review for a fragrance. Verified purchase is checked automatically against completed orders.
   */
  static async submitReview(params: {
    customerId: string;
    productId: string;
    orderItemId?: string;
    rating: number;
    title?: string;
    body: string;
    longevityRating?: number;
    sillageRating?: number;
    imageUrls?: string[];
  }) {
    const review = await prisma.$transaction(async (tx) => {
      // Serialize submissions for the same customer/product pair. This closes the
      // rapid double-submit race without requiring destructive cleanup of legacy rows.
      const submissionLock = `${params.customerId}:${params.productId}`;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${submissionLock}))`;

      const productExists = await tx.product.findUnique({
        where: { id: params.productId },
        select: { id: true },
      });
      if (!productExists) {
        throw new ApiError(404, "PRODUCT_NOT_FOUND", "This product is no longer available for review.");
      }

      const existingReview = await tx.review.findFirst({
        where: {
          customerId: params.customerId,
          productId: params.productId,
        },
        select: { id: true },
      });
      if (existingReview) {
        throw new ApiError(409, "REVIEW_ALREADY_EXISTS", "You have already reviewed this product.");
      }

      // Verified-purchase status must belong to this customer and this product.
      // An order item for another fragrance must never grant a verified badge.
      let isVerifiedPurchase = false;
      if (params.orderItemId) {
        const orderItem = await tx.orderItem.findFirst({
          where: {
            id: params.orderItemId,
            variant: { productId: params.productId },
            order: { customerId: params.customerId, status: "DELIVERED" },
          },
          select: { id: true },
        });
        isVerifiedPurchase = Boolean(orderItem);
      } else {
        const pastDelivered = await tx.orderItem.findFirst({
          where: {
            variant: { productId: params.productId },
            order: { customerId: params.customerId, status: "DELIVERED" },
          },
          select: { id: true },
        });
        isVerifiedPurchase = Boolean(pastDelivered);
      }

      return tx.review.create({
        data: {
          customerId: params.customerId,
          productId: params.productId,
          orderItemId: params.orderItemId,
          rating: Math.min(5, Math.max(1, Math.round(params.rating))),
          title: params.title,
          body: params.body,
          longevityRating: params.longevityRating,
          sillageRating: params.sillageRating,
          isVerifiedPurchase,
          status: isVerifiedPurchase ? "APPROVED" : "PENDING",
          images: params.imageUrls && params.imageUrls.length > 0
            ? {
                create: params.imageUrls.map((url) => ({ imageUrl: url })),
              }
            : undefined,
        },
        include: {
          customer: true,
          images: true,
          product: { select: { id: true, nameEn: true, nameAr: true, brand: true } },
        },
      });
    });

    if (review.status === "APPROVED") {
      await this.recalculateProductRating(params.productId);
    }

    return review;
  }

  /**
   * Recalculates product average rating and rating count
   */
  static async recalculateProductRating(productId: string) {
    const approvedReviews = await prisma.review.findMany({
      where: { productId, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      select: { customerId: true, rating: true },
    });

    // Legacy test runs created repeated rows. Count the newest approved review
    // per customer so storefront aggregates are correct without deleting data.
    const uniqueReviews = approvedReviews.filter(
      (review, index, rows) => rows.findIndex((candidate) => candidate.customerId === review.customerId) === index,
    );
    const average = uniqueReviews.length > 0
      ? uniqueReviews.reduce((sum, review) => sum + review.rating, 0) / uniqueReviews.length
      : 0;

    await prisma.product.update({
      where: { id: productId },
      data: {
        ratingAverage: new Decimal(average.toFixed(2)),
        ratingCount: uniqueReviews.length,
      },
    });
  }

  /**
   * Get approved reviews with customer metadata and ratings distribution for storefront PDP
   */
  static async getProductReviews(productId: string) {
    const reviews = await prisma.review.findMany({
      where: { productId, status: "APPROVED" },
      orderBy: { createdAt: "desc" },
      include: {
        customer: { select: { firstName: true, lastName: true } },
        images: true,
      },
    });

    // Preserve the newest legitimate review for each customer while suppressing
    // legacy duplicate rows created by the old database-backed test suite.
    const seenCustomers = new Set<string>();
    return reviews.filter((review) => {
      if (seenCustomers.has(review.customerId)) return false;
      seenCustomers.add(review.customerId);
      return true;
    });
  }

  /**
   * Get all reviews across the store for admin moderation
   */
  static async getAllReviews(status?: ReviewStatus) {
    const reviews = await prisma.review.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: "desc" },
      include: {
        customer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
        product: {
          select: {
            id: true,
            nameEn: true,
            nameAr: true,
            slug: true,
            images: true,
            brand: { select: { name: true } },
          },
        },
        images: true,
      },
    });

    return reviews;
  }

  /**
   * Update review status (approve, reject, or set pending) and re-sync product ratings
   */
  static async updateReviewStatus(
    reviewId: string,
    status: ReviewStatus,
    adminUserId?: string
  ) {
    const review = await prisma.review.findUnique({
      where: { id: reviewId },
    });

    if (!review) {
      throw new Error(`Review with ID ${reviewId} not found`);
    }

    const updated = await prisma.review.update({
      where: { id: reviewId },
      data: { status },
      include: {
        customer: { select: { id: true, firstName: true, lastName: true, email: true } },
        product: { select: { id: true, nameEn: true, nameAr: true, slug: true } },
      },
    });

    // Re-calculate rating for affected product
    await this.recalculateProductRating(review.productId);

    if (adminUserId) {
      await prisma.auditLog.create({
        data: {
          adminUserId,
          action: "REVIEW_STATUS_UPDATED",
          resourceType: "REVIEW",
          resourceId: reviewId,
          diff: { previousStatus: review.status, newStatus: status },
        },
      }).catch(() => null);
    }

    return updated;
  }

}
