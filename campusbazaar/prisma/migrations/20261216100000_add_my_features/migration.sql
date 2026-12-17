-- CreateTable
CREATE TABLE "UserProfile" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "emailVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailVerificationToken" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "codeHash" VARCHAR(100) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceDropNotice" (
    "id" SERIAL NOT NULL,
    "priceChangeId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "notifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceDropNotice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BulkOrderSetting" (
    "id" INTEGER NOT NULL,
    "minMeals" INTEGER NOT NULL DEFAULT 20,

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
CREATE TABLE "OrderGroup" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "leaderId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderGroupMember" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderGroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BulkOrder" (
    "id" SERIAL NOT NULL,
    "groupId" INTEGER NOT NULL,
    "placedById" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "foodListingId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "subtotal" DOUBLE PRECISION NOT NULL,
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "declineReason" TEXT,
    "handoverCode" TEXT,
    "pickupStart" TIMESTAMP(3) NOT NULL,
    "pickupEnd" TIMESTAMP(3) NOT NULL,
    "consumeWithinHours" INTEGER,
    "placedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "noShowAt" TIMESTAMP(3),

    CONSTRAINT "BulkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallMenuItem" (
    "id" SERIAL NOT NULL,
    "stallId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "price" DOUBLE PRECISION NOT NULL,
    "quantityAvailable" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StallMenuItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallPreorderSetting" (
    "id" SERIAL NOT NULL,
    "stallId" INTEGER NOT NULL,
    "isOpen" BOOLEAN NOT NULL DEFAULT true,
    "closesAt" TIMESTAMP(3),

    CONSTRAINT "StallPreorderSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallPreOrder" (
    "id" SERIAL NOT NULL,
    "stallId" INTEGER NOT NULL,
    "studentId" INTEGER NOT NULL,
    "pickupCode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RESERVED',
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "collectedAt" TIMESTAMP(3),

    CONSTRAINT "StallPreOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallPreOrderItem" (
    "id" SERIAL NOT NULL,
    "preOrderId" INTEGER NOT NULL,
    "menuItemId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "StallPreOrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_userId_idx" ON "EmailVerificationToken"("userId");

-- CreateIndex
CREATE INDEX "Notification_userId_isRead_idx" ON "Notification"("userId", "isRead");

-- CreateIndex
CREATE UNIQUE INDEX "PriceDropNotice_priceChangeId_key" ON "PriceDropNotice"("priceChangeId");

-- CreateIndex
CREATE UNIQUE INDEX "BulkDiscountTier_minQuantity_key" ON "BulkDiscountTier"("minQuantity");

-- CreateIndex
CREATE INDEX "OrderGroup_leaderId_idx" ON "OrderGroup"("leaderId");

-- CreateIndex
CREATE INDEX "OrderGroupMember_userId_idx" ON "OrderGroupMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderGroupMember_groupId_userId_key" ON "OrderGroupMember"("groupId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "BulkOrder_handoverCode_key" ON "BulkOrder"("handoverCode");

-- CreateIndex
CREATE INDEX "BulkOrder_sellerId_pickupStart_idx" ON "BulkOrder"("sellerId", "pickupStart");

-- CreateIndex
CREATE INDEX "BulkOrder_groupId_idx" ON "BulkOrder"("groupId");

-- CreateIndex
CREATE INDEX "BulkOrder_status_idx" ON "BulkOrder"("status");

-- CreateIndex
CREATE INDEX "StallMenuItem_stallId_idx" ON "StallMenuItem"("stallId");

-- CreateIndex
CREATE UNIQUE INDEX "StallPreorderSetting_stallId_key" ON "StallPreorderSetting"("stallId");

-- CreateIndex
CREATE UNIQUE INDEX "StallPreOrder_pickupCode_key" ON "StallPreOrder"("pickupCode");

-- CreateIndex
CREATE INDEX "StallPreOrder_stallId_status_idx" ON "StallPreOrder"("stallId", "status");

-- CreateIndex
CREATE INDEX "StallPreOrder_studentId_idx" ON "StallPreOrder"("studentId");

-- AddForeignKey
ALTER TABLE "OrderGroupMember" ADD CONSTRAINT "OrderGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "OrderGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BulkOrder" ADD CONSTRAINT "BulkOrder_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "OrderGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallPreOrderItem" ADD CONSTRAINT "StallPreOrderItem_preOrderId_fkey" FOREIGN KEY ("preOrderId") REFERENCES "StallPreOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
