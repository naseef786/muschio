-- AlterTable
ALTER TABLE "Order" ADD COLUMN "guestAccessEpoch" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "GuestOrderRecoveryChallenge" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "otpHash" TEXT NOT NULL,
    "magicTokenHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "ipAddressHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GuestOrderRecoveryChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GuestOrderRecoveryChallenge_magicTokenHash_key" ON "GuestOrderRecoveryChallenge"("magicTokenHash");

-- CreateIndex
CREATE INDEX "GuestOrderRecoveryChallenge_orderId_createdAt_idx" ON "GuestOrderRecoveryChallenge"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "GuestOrderRecoveryChallenge_emailHash_createdAt_idx" ON "GuestOrderRecoveryChallenge"("emailHash", "createdAt");

-- CreateIndex
CREATE INDEX "GuestOrderRecoveryChallenge_expiresAt_idx" ON "GuestOrderRecoveryChallenge"("expiresAt");

-- AddForeignKey
ALTER TABLE "GuestOrderRecoveryChallenge" ADD CONSTRAINT "GuestOrderRecoveryChallenge_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
