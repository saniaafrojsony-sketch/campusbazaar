-- Course-linked item notices, group/bulk orders, stall menu and pre-orders.
-- Only NEW tables are created here. No existing table is changed.

-- CreateTable
CREATE TABLE "PriceChangeNotice" (
    "id" SERIAL NOT NULL,
    "priceChangeId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceChangeNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BulkOrderSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "minMeals" INTEGER NOT NULL DEFAULT 20,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BulkOrderSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BulkDiscountTier" (
    "id" SERIAL NOT NULL,
    "minQuantity" INTEGER NOT NULL,
    "discountPercent" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "BulkDiscountTier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupOrder" (
    "id" SERIAL NOT NULL,
    "groupName" TEXT NOT NULL,
    "groupType" TEXT NOT NULL DEFAULT 'STUDY_GROUP',
    "organizerId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "foodListingId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL,
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "platformFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "pickupPoint" TEXT NOT NULL DEFAULT 'Campus',
    "consumeWithinHours" INTEGER,
    "pickupStart" TIMESTAMP(3) NOT NULL,
    "pickupEnd" TIMESTAMP(3) NOT NULL,
    "handoverCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "declineReason" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "noShowAt" TIMESTAMP(3),

    CONSTRAINT "GroupOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GroupOrderMember" (
    "id" SERIAL NOT NULL,
    "groupOrderId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupOrderMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallItem" (
    "id" SERIAL NOT NULL,
    "stallId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "quantityAvailable" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StallItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallPreorder" (
    "id" SERIAL NOT NULL,
    "stallId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "pickupCode" TEXT NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RESERVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "collectedAt" TIMESTAMP(3),
    "collectedBy" INTEGER,
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "StallPreorder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallPreorderLine" (
    "id" SERIAL NOT NULL,
    "preorderId" INTEGER NOT NULL,
    "stallItemId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "lineTotal" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "StallPreorderLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PriceChangeNotice_priceChangeId_key" ON "PriceChangeNotice"("priceChangeId");

-- CreateIndex
CREATE INDEX "PriceChangeNotice_sellerId_idx" ON "PriceChangeNotice"("sellerId");

-- CreateIndex
CREATE UNIQUE INDEX "BulkDiscountTier_minQuantity_key" ON "BulkDiscountTier"("minQuantity");

-- CreateIndex
CREATE UNIQUE INDEX "GroupOrder_handoverCode_key" ON "GroupOrder"("handoverCode");

-- CreateIndex
CREATE INDEX "GroupOrder_sellerId_pickupStart_idx" ON "GroupOrder"("sellerId", "pickupStart");

-- CreateIndex
CREATE INDEX "GroupOrder_organizerId_idx" ON "GroupOrder"("organizerId");

-- CreateIndex
CREATE INDEX "GroupOrder_status_idx" ON "GroupOrder"("status");

-- CreateIndex
CREATE INDEX "GroupOrderMember_userId_idx" ON "GroupOrderMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupOrderMember_groupOrderId_userId_key" ON "GroupOrderMember"("groupOrderId", "userId");

-- CreateIndex
CREATE INDEX "StallItem_stallId_idx" ON "StallItem"("stallId");

-- CreateIndex
CREATE UNIQUE INDEX "StallPreorder_pickupCode_key" ON "StallPreorder"("pickupCode");

-- CreateIndex
CREATE INDEX "StallPreorder_stallId_status_idx" ON "StallPreorder"("stallId", "status");

-- CreateIndex
CREATE INDEX "StallPreorder_studentId_idx" ON "StallPreorder"("studentId");

-- CreateIndex
CREATE INDEX "StallPreorderLine_preorderId_idx" ON "StallPreorderLine"("preorderId");

-- CreateIndex
CREATE INDEX "StallPreorderLine_stallItemId_idx" ON "StallPreorderLine"("stallItemId");

-- AddForeignKey
ALTER TABLE "GroupOrderMember" ADD CONSTRAINT "GroupOrderMember_groupOrderId_fkey" FOREIGN KEY ("groupOrderId") REFERENCES "GroupOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallPreorderLine" ADD CONSTRAINT "StallPreorderLine_preorderId_fkey" FOREIGN KEY ("preorderId") REFERENCES "StallPreorder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallPreorderLine" ADD CONSTRAINT "StallPreorderLine_stallItemId_fkey" FOREIGN KEY ("stallItemId") REFERENCES "StallItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
