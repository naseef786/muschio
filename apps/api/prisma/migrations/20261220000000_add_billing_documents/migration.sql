-- CreateEnum
CREATE TYPE "BillingDocumentType" AS ENUM ('ORDER_INVOICE', 'TAX_INVOICE', 'PAYMENT_RECEIPT', 'CREDIT_NOTE');

-- CreateEnum
CREATE TYPE "BillingDocumentStatus" AS ENUM ('ISSUED', 'BLOCKED', 'VOID');

-- CreateTable
CREATE TABLE "BillingDocumentSequence" (
    "key" TEXT NOT NULL,
    "lastValue" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingDocumentSequence_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "BillingDocument" (
    "id" TEXT NOT NULL,
    "documentNumber" TEXT NOT NULL,
    "documentType" "BillingDocumentType" NOT NULL,
    "status" "BillingDocumentStatus" NOT NULL DEFAULT 'ISSUED',
    "idempotencyKey" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "paymentId" TEXT,
    "refundReference" TEXT,
    "originalDocumentId" TEXT,
    "originalDocumentNumber" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'AED',
    "subtotalAmount" DECIMAL(10,2) NOT NULL,
    "discountAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "shippingAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "codFeeAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "totalAmount" DECIMAL(10,2) NOT NULL,
    "paymentStatus" TEXT NOT NULL,
    "paymentMethod" TEXT,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "blockerCode" TEXT,
    "blockerMessage" TEXT,
    "snapshot" JSONB NOT NULL,
    "pdfBytes" BYTEA,
    "pdfSha256" TEXT,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BillingDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillingDocument_documentNumber_key" ON "BillingDocument"("documentNumber");

-- CreateIndex
CREATE UNIQUE INDEX "BillingDocument_idempotencyKey_key" ON "BillingDocument"("idempotencyKey");

-- CreateIndex
CREATE INDEX "BillingDocument_orderId_documentType_issuedAt_idx" ON "BillingDocument"("orderId", "documentType", "issuedAt");

-- CreateIndex
CREATE INDEX "BillingDocument_documentNumber_idx" ON "BillingDocument"("documentNumber");

-- CreateIndex
CREATE INDEX "BillingDocument_status_idx" ON "BillingDocument"("status");

-- CreateIndex
CREATE INDEX "BillingDocument_refundReference_idx" ON "BillingDocument"("refundReference");

-- AddForeignKey
ALTER TABLE "BillingDocument" ADD CONSTRAINT "BillingDocument_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
