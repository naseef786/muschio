import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma, isDatabaseConfigured } from "../src/prisma";
import { ReviewsService } from "../src/services/reviews.service";

// These tests create database rows. Require an explicit opt-in so a developer's
// normal DATABASE_URL can never turn a test run into production data pollution.
const runDatabaseIntegrationTests =
  isDatabaseConfigured && process.env.RUN_DATABASE_INTEGRATION_TESTS === "true";

describe.skipIf(!runDatabaseIntegrationTests)("Product Reviews System E2E Audit", () => {
  const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let brandId: string;
  let customerId: string;
  let secondCustomerId: string;
  const productIds: string[] = [];

  beforeAll(async () => {
    const brand = await prisma.brand.create({
      data: {
        name: `Review Test Maison ${runId}`,
        slug: `review-test-maison-${runId}`,
      },
    });
    brandId = brand.id;

    const products = await Promise.all(
      ["submission", "moderation", "listing"].map((purpose) =>
        prisma.product.create({
          data: {
            brandId,
            nameEn: `Review Test Product ${purpose} ${runId}`,
            nameAr: `منتج اختبار التقييم ${purpose}`,
            slug: `review-test-${purpose}-${runId}`,
          },
        }),
      ),
    );
    productIds.push(...products.map((product) => product.id));

    const [customer, secondCustomer] = await Promise.all([
      prisma.customer.create({
        data: {
          email: `review-test-${runId}@example.invalid`,
          firstName: "Review",
          lastName: "Tester",
        },
      }),
      prisma.customer.create({
        data: {
          email: `review-test-second-${runId}@example.invalid`,
          firstName: "Second",
          lastName: "Tester",
        },
      }),
    ]);
    customerId = customer.id;
    secondCustomerId = secondCustomer.id;
  }, 25_000);

  afterAll(async () => {
    if (productIds.length > 0) {
      await prisma.review.deleteMany({ where: { productId: { in: productIds } } });
      await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    }
    if (customerId || secondCustomerId) {
      await prisma.customer.deleteMany({
        where: { id: { in: [customerId, secondCustomerId].filter(Boolean) } },
      });
    }
    if (brandId) {
      await prisma.brand.deleteMany({ where: { id: brandId } });
    }
  }, 25_000);

  it("submits one pending review for a customer without a delivered purchase", async () => {
    const review = await ReviewsService.submitReview({
      customerId,
      productId: productIds[0]!,
      rating: 5,
      title: "Majestic Sillage in Dubai",
      body: "Unrivaled longevity and projection across a full day of wear.",
      longevityRating: 5,
      sillageRating: 5,
    });

    expect(review.productId).toBe(productIds[0]);
    expect(review.rating).toBe(5);
    expect(review.status).toBe("PENDING");
    expect(review.isVerifiedPurchase).toBe(false);
  }, 35_000);

  it("rejects a second review from the same customer for the same product", async () => {
    await expect(
      ReviewsService.submitReview({
        customerId,
        productId: productIds[0]!,
        rating: 4,
        body: "A second submission must not create another storefront card.",
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "REVIEW_ALREADY_EXISTS",
    });
  }, 35_000);

  it("moderates a pending review and recalculates product ratings", async () => {
    const pendingReview = await prisma.review.create({
      data: {
        customerId,
        productId: productIds[1]!,
        rating: 4,
        title: "Balanced amber and leather",
        body: "A measured opening that settles into a warm amber base.",
        status: "PENDING",
        isVerifiedPurchase: false,
      },
    });

    const approved = await ReviewsService.updateReviewStatus(pendingReview.id, "APPROVED");
    expect(approved.status).toBe("APPROVED");

    const product = await prisma.product.findUnique({
      where: { id: productIds[1] },
      select: { ratingAverage: true, ratingCount: true },
    });
    expect(Number(product?.ratingAverage)).toBe(4);
    expect(product?.ratingCount).toBe(1);
  }, 35_000);

  it("lists only approved reviews and suppresses legacy repeats per customer", async () => {
    await prisma.review.createMany({
      data: [
        {
          customerId: secondCustomerId,
          productId: productIds[2]!,
          rating: 4,
          title: "Approved review",
          body: "This approved review should be visible on the product page.",
          status: "APPROVED",
        },
        {
          customerId: secondCustomerId,
          productId: productIds[2]!,
          rating: 4,
          title: "Legacy repeated review",
          body: "Only the newest approved review for this customer should be shown.",
          status: "APPROVED",
        },
        {
          customerId,
          productId: productIds[2]!,
          rating: 1,
          title: "Rejected review",
          body: "This rejected review must never appear on the storefront.",
          status: "REJECTED",
        },
      ],
    });

    const publicReviews = await ReviewsService.getProductReviews(productIds[2]!);
    expect(publicReviews).toHaveLength(1);
    expect(publicReviews[0]?.status).toBe("APPROVED");
    expect(publicReviews[0]?.customerId).toBe(secondCustomerId);
  }, 35_000);

  it("lists reviews with product and customer data for moderation", async () => {
    const allReviews = await ReviewsService.getAllReviews();
    const testReview = allReviews.find((review) => productIds.includes(review.productId));

    expect(testReview).toBeDefined();
    expect(testReview).toHaveProperty("customer");
    expect(testReview).toHaveProperty("product");
  }, 35_000);
});
