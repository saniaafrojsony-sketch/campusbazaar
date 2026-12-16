-- AlterTable
ALTER TABLE "PlatformSetting" ADD COLUMN     "buyerBlockDays" INTEGER NOT NULL DEFAULT 7,
ADD COLUMN     "buyerNoShowLimit" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN     "platformFeePercent" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
ADD COLUMN     "sellerReportLimit" INTEGER NOT NULL DEFAULT 3;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "blockedUntil" TIMESTAMP(3),
ADD COLUMN     "isSuspended" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "missedPickupCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "suspendedReason" TEXT;

-- CreateTable
CREATE TABLE "FairStall" (
    "id" SERIAL NOT NULL,
    "fairName" TEXT NOT NULL DEFAULT 'Campus Club Fair',
    "clubName" TEXT NOT NULL,
    "stallCode" TEXT NOT NULL,
    "repId" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FairStall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallSale" (
    "id" SERIAL NOT NULL,
    "stallId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "recordedBy" INTEGER NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StallSale_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DisputeReport" (
    "id" SERIAL NOT NULL,
    "orderRef" TEXT NOT NULL,
    "orderType" TEXT NOT NULL DEFAULT 'FOOD',
    "orderAmount" DOUBLE PRECISION NOT NULL,
    "pickupAt" TIMESTAMP(3) NOT NULL,
    "reporterId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "photoUrl" TEXT,
    "sellerReply" TEXT,
    "sellerRepliedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "adminNote" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DisputeReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NoShowLog" (
    "id" SERIAL NOT NULL,
    "studentId" INTEGER NOT NULL,
    "orderRef" TEXT NOT NULL,
    "recordedBy" INTEGER NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NoShowLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NotificationLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "emailTo" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FairStall_stallCode_key" ON "FairStall"("stallCode");

-- CreateIndex
CREATE INDEX "FairStall_repId_idx" ON "FairStall"("repId");

-- CreateIndex
CREATE INDEX "StallSale_stallId_idx" ON "StallSale"("stallId");

-- CreateIndex
CREATE INDEX "DisputeReport_reporterId_idx" ON "DisputeReport"("reporterId");

-- CreateIndex
CREATE INDEX "DisputeReport_sellerId_idx" ON "DisputeReport"("sellerId");

-- CreateIndex
CREATE INDEX "DisputeReport_status_idx" ON "DisputeReport"("status");

-- CreateIndex
CREATE INDEX "NoShowLog_studentId_idx" ON "NoShowLog"("studentId");

-- CreateIndex
CREATE INDEX "NotificationLog_userId_idx" ON "NotificationLog"("userId");

-- AddForeignKey
ALTER TABLE "FairStall" ADD CONSTRAINT "FairStall_repId_fkey" FOREIGN KEY ("repId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallSale" ADD CONSTRAINT "StallSale_stallId_fkey" FOREIGN KEY ("stallId") REFERENCES "FairStall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputeReport" ADD CONSTRAINT "DisputeReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputeReport" ADD CONSTRAINT "DisputeReport_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
