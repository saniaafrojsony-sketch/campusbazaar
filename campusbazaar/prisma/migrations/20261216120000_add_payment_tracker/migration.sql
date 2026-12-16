-- Feature 3: Payment Tracker and Transaction Ledger with fee snapshot and self-referencing adjustments.

CREATE TABLE "Payment" (
    "id" SERIAL NOT NULL,
    "payerId" INTEGER NOT NULL,
    "earnerId" INTEGER NOT NULL,
    "taskType" TEXT NOT NULL,
    "taskLabel" TEXT NOT NULL,
    "referenceId" INTEGER,
    "amount" DOUBLE PRECISION NOT NULL,
    "platformFee" DOUBLE PRECISION NOT NULL,
    "netAmount" DOUBLE PRECISION NOT NULL,
    "feeRateSnapshot" DOUBLE PRECISION NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'BKASH',
    "bkashTrxId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "payerConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "earnerConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "authorizerVerified" BOOLEAN NOT NULL DEFAULT false,
    "isImmutable" BOOLEAN NOT NULL DEFAULT false,
    "adjustmentForId" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Payment_payerId_idx" ON "Payment"("payerId");
CREATE INDEX "Payment_earnerId_idx" ON "Payment"("earnerId");
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

ALTER TABLE "Payment" ADD CONSTRAINT "Payment_payerId_fkey" FOREIGN KEY ("payerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_earnerId_fkey" FOREIGN KEY ("earnerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_adjustmentForId_fkey" FOREIGN KEY ("adjustmentForId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
