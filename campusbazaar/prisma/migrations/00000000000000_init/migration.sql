-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "allergens" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "isSuspended" BOOLEAN NOT NULL DEFAULT false,
    "suspendedReason" TEXT,
    "blockedUntil" TIMESTAMP(3),
    "missedPickupCount" INTEGER NOT NULL DEFAULT 0,
    "trustScore" DOUBLE PRECISION NOT NULL DEFAULT 100,
    "averageRating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ratingCount" INTEGER NOT NULL DEFAULT 0,
    "trustAlertSentAt" TIMESTAMP(3),
    "trustUpdatedAt" TIMESTAMP(3),
    "clubName" TEXT,
    "clubRepApproved" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "minFoodPrice" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "maxFoodPrice" DOUBLE PRECISION NOT NULL DEFAULT 500,
    "weeklyPriceDropPercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "likeNewFactor" DOUBLE PRECISION NOT NULL DEFAULT 0.75,
    "goodFactor" DOUBLE PRECISION NOT NULL DEFAULT 0.6,
    "fairFactor" DOUBLE PRECISION NOT NULL DEFAULT 0.4,
    "platformFeePercent" DOUBLE PRECISION NOT NULL DEFAULT 5.0,
    "sellerReportLimit" INTEGER NOT NULL DEFAULT 3,
    "buyerNoShowLimit" INTEGER NOT NULL DEFAULT 3,
    "buyerBlockDays" INTEGER NOT NULL DEFAULT 7,
    "defaultMaxPerOrder" INTEGER NOT NULL DEFAULT 5,
    "trustWeightRating" DOUBLE PRECISION NOT NULL DEFAULT 60,
    "trustWeightCompleted" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "trustWeightReports" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "trustWeightMissed" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "trustCompletedTarget" INTEGER NOT NULL DEFAULT 20,
    "trustAlertThreshold" DOUBLE PRECISION NOT NULL DEFAULT 60,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lateFeePerDay" DOUBLE PRECISION NOT NULL DEFAULT 15,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FoodListing" (
    "id" SERIAL NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "photoUrl" TEXT,
    "price" DOUBLE PRECISION NOT NULL,
    "quantityCap" INTEGER NOT NULL,
    "quantityLeft" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "allergens" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isHalal" BOOLEAN NOT NULL DEFAULT false,
    "isVeg" BOOLEAN NOT NULL DEFAULT false,
    "pickupPoint" TEXT NOT NULL DEFAULT 'Campus',
    "maxPerOrder" INTEGER NOT NULL DEFAULT 5,
    "consumeWithinHours" INTEGER,
    "orderCutoff" TIMESTAMP(3) NOT NULL,
    "pickupStart" TIMESTAMP(3) NOT NULL,
    "pickupEnd" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FoodListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookListing" (
    "id" SERIAL NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "itemType" TEXT NOT NULL DEFAULT 'BOOK',
    "title" TEXT NOT NULL,
    "photoUrl" TEXT,
    "courseCode" TEXT,
    "condition" TEXT NOT NULL,
    "originalPrice" DOUBLE PRECISION NOT NULL,
    "suggestedPrice" DOUBLE PRECISION NOT NULL,
    "askingPrice" DOUBLE PRECISION NOT NULL,
    "currentPrice" DOUBLE PRECISION NOT NULL,
    "floorPrice" DOUBLE PRECISION NOT NULL,
    "weeklyDropPercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "nextPriceDropAt" TIMESTAMP(3),
    "pickupPoint" TEXT,
    "reservedById" INTEGER,
    "handoverCode" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookListing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PriceChange" (
    "id" SERIAL NOT NULL,
    "bookListingId" INTEGER NOT NULL,
    "oldPrice" DOUBLE PRECISION NOT NULL,
    "newPrice" DOUBLE PRECISION NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PriceChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FairStall" (
    "id" SERIAL NOT NULL,
    "fairName" TEXT NOT NULL DEFAULT 'Campus Club Fair',
    "clubName" TEXT NOT NULL,
    "stallCode" TEXT NOT NULL,
    "repId" INTEGER NOT NULL,
    "fairId" INTEGER,
    "applicationId" INTEGER,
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

-- CreateTable
CREATE TABLE "FoodOrder" (
    "id" SERIAL NOT NULL,
    "studentId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "foodListingId" INTEGER NOT NULL,
    "itemName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DOUBLE PRECISION NOT NULL,
    "totalAmount" DOUBLE PRECISION NOT NULL,
    "platformFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "handoverCode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PLACED',
    "pickupStart" TIMESTAMP(3) NOT NULL,
    "pickupEnd" TIMESTAMP(3) NOT NULL,
    "placedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "noShowAt" TIMESTAMP(3),

    CONSTRAINT "FoodOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Rating" (
    "id" SERIAL NOT NULL,
    "raterId" INTEGER NOT NULL,
    "sellerId" INTEGER NOT NULL,
    "orderType" TEXT NOT NULL DEFAULT 'FOOD',
    "orderId" INTEGER NOT NULL,
    "stars" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Rating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fair" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "location" TEXT NOT NULL,
    "totalStalls" INTEGER NOT NULL,
    "perClubLimit" INTEGER NOT NULL,
    "createdById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Fair_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StallApplication" (
    "id" SERIAL NOT NULL,
    "fairId" INTEGER NOT NULL,
    "clubName" TEXT NOT NULL,
    "repId" INTEGER NOT NULL,
    "requestedStalls" INTEGER NOT NULL DEFAULT 1,
    "priorStalls" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "decisionNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StallApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookRental" (
    "id" SERIAL NOT NULL,
    "bookTitle" TEXT NOT NULL,
    "courseCode" TEXT,
    "ownerId" INTEGER NOT NULL,
    "renterId" INTEGER,
    "rentalDays" INTEGER NOT NULL,
    "rentalFee" DOUBLE PRECISION NOT NULL,
    "depositAmount" DOUBLE PRECISION NOT NULL,
    "lateFeePerDay" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "rentedAt" TIMESTAMP(3),
    "dueDate" TIMESTAMP(3),
    "returnedAt" TIMESTAMP(3),
    "lateDays" INTEGER NOT NULL DEFAULT 0,
    "lateFeeDeducted" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "depositRefunded" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reminderSent" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookRental_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwapPost" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "haveTitle" TEXT NOT NULL,
    "haveValue" DOUBLE PRECISION NOT NULL,
    "wantTitle" TEXT NOT NULL,
    "wantValue" DOUBLE PRECISION NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SwapPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwapCycle" (
    "id" SERIAL NOT NULL,
    "cycleSize" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SwapCycle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwapParticipant" (
    "id" SERIAL NOT NULL,
    "cycleId" INTEGER NOT NULL,
    "postId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "givesItem" TEXT NOT NULL,
    "givesValue" DOUBLE PRECISION NOT NULL,
    "receivesItem" TEXT NOT NULL,
    "receivesValue" DOUBLE PRECISION NOT NULL,
    "suggestedTopUp" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "confirmedReceipt" BOOLEAN NOT NULL DEFAULT false,
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "SwapParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "emailQueued" BOOLEAN NOT NULL DEFAULT false,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WishlistItem" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "keyword" TEXT NOT NULL DEFAULT '',
    "courseCode" TEXT,
    "maxPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WishlistItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NeedRequest" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "courseCode" TEXT,
    "maxBudget" DOUBLE PRECISION,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NeedRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NeedReply" (
    "id" SERIAL NOT NULL,
    "needRequestId" INTEGER NOT NULL,
    "responderId" INTEGER NOT NULL,
    "message" TEXT NOT NULL,
    "offeredPrice" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NeedReply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "FoodListing_sellerId_idx" ON "FoodListing"("sellerId");

-- CreateIndex
CREATE INDEX "FoodListing_category_idx" ON "FoodListing"("category");

-- CreateIndex
CREATE INDEX "FoodListing_pickupPoint_idx" ON "FoodListing"("pickupPoint");

-- CreateIndex
CREATE INDEX "BookListing_sellerId_idx" ON "BookListing"("sellerId");

-- CreateIndex
CREATE INDEX "BookListing_courseCode_idx" ON "BookListing"("courseCode");

-- CreateIndex
CREATE INDEX "BookListing_status_idx" ON "BookListing"("status");

-- CreateIndex
CREATE INDEX "PriceChange_bookListingId_idx" ON "PriceChange"("bookListingId");

-- CreateIndex
CREATE UNIQUE INDEX "FairStall_stallCode_key" ON "FairStall"("stallCode");

-- CreateIndex
CREATE INDEX "FairStall_repId_idx" ON "FairStall"("repId");

-- CreateIndex
CREATE INDEX "FairStall_fairId_idx" ON "FairStall"("fairId");

-- CreateIndex
CREATE INDEX "FairStall_applicationId_idx" ON "FairStall"("applicationId");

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

-- CreateIndex
CREATE UNIQUE INDEX "FoodOrder_handoverCode_key" ON "FoodOrder"("handoverCode");

-- CreateIndex
CREATE INDEX "FoodOrder_studentId_idx" ON "FoodOrder"("studentId");

-- CreateIndex
CREATE INDEX "FoodOrder_sellerId_pickupStart_idx" ON "FoodOrder"("sellerId", "pickupStart");

-- CreateIndex
CREATE INDEX "FoodOrder_status_idx" ON "FoodOrder"("status");

-- CreateIndex
CREATE INDEX "Rating_sellerId_idx" ON "Rating"("sellerId");

-- CreateIndex
CREATE INDEX "Rating_raterId_idx" ON "Rating"("raterId");

-- CreateIndex
CREATE UNIQUE INDEX "Rating_orderType_orderId_key" ON "Rating"("orderType", "orderId");

-- CreateIndex
CREATE INDEX "Fair_date_idx" ON "Fair"("date");

-- CreateIndex
CREATE INDEX "Fair_createdById_idx" ON "Fair"("createdById");

-- CreateIndex
CREATE INDEX "StallApplication_fairId_status_idx" ON "StallApplication"("fairId", "status");

-- CreateIndex
CREATE INDEX "StallApplication_repId_idx" ON "StallApplication"("repId");

-- CreateIndex
CREATE INDEX "StallApplication_clubName_idx" ON "StallApplication"("clubName");

-- CreateIndex
CREATE UNIQUE INDEX "StallApplication_fairId_repId_key" ON "StallApplication"("fairId", "repId");

-- CreateIndex
CREATE INDEX "BookRental_ownerId_idx" ON "BookRental"("ownerId");

-- CreateIndex
CREATE INDEX "BookRental_renterId_idx" ON "BookRental"("renterId");

-- CreateIndex
CREATE INDEX "BookRental_status_idx" ON "BookRental"("status");

-- CreateIndex
CREATE INDEX "SwapPost_userId_idx" ON "SwapPost"("userId");

-- CreateIndex
CREATE INDEX "SwapPost_status_idx" ON "SwapPost"("status");

-- CreateIndex
CREATE INDEX "SwapParticipant_cycleId_idx" ON "SwapParticipant"("cycleId");

-- CreateIndex
CREATE INDEX "SwapParticipant_userId_idx" ON "SwapParticipant"("userId");

-- CreateIndex
CREATE INDEX "Notification_userId_read_idx" ON "Notification"("userId", "read");

-- CreateIndex
CREATE INDEX "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_userId_dedupeKey_key" ON "Notification"("userId", "dedupeKey");

-- CreateIndex
CREATE INDEX "WishlistItem_userId_idx" ON "WishlistItem"("userId");

-- CreateIndex
CREATE INDEX "NeedRequest_userId_idx" ON "NeedRequest"("userId");

-- CreateIndex
CREATE INDEX "NeedRequest_status_idx" ON "NeedRequest"("status");

-- CreateIndex
CREATE INDEX "NeedReply_needRequestId_idx" ON "NeedReply"("needRequestId");

-- CreateIndex
CREATE INDEX "Payment_payerId_idx" ON "Payment"("payerId");

-- CreateIndex
CREATE INDEX "Payment_earnerId_idx" ON "Payment"("earnerId");

-- CreateIndex
CREATE INDEX "Payment_status_idx" ON "Payment"("status");

-- CreateIndex
CREATE UNIQUE INDEX "UserProfile_userId_key" ON "UserProfile"("userId");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_userId_idx" ON "EmailVerificationToken"("userId");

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
ALTER TABLE "FoodListing" ADD CONSTRAINT "FoodListing_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookListing" ADD CONSTRAINT "BookListing_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PriceChange" ADD CONSTRAINT "PriceChange_bookListingId_fkey" FOREIGN KEY ("bookListingId") REFERENCES "BookListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FairStall" ADD CONSTRAINT "FairStall_repId_fkey" FOREIGN KEY ("repId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FairStall" ADD CONSTRAINT "FairStall_fairId_fkey" FOREIGN KEY ("fairId") REFERENCES "Fair"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FairStall" ADD CONSTRAINT "FairStall_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "StallApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallSale" ADD CONSTRAINT "StallSale_stallId_fkey" FOREIGN KEY ("stallId") REFERENCES "FairStall"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputeReport" ADD CONSTRAINT "DisputeReport_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DisputeReport" ADD CONSTRAINT "DisputeReport_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodOrder" ADD CONSTRAINT "FoodOrder_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodOrder" ADD CONSTRAINT "FoodOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FoodOrder" ADD CONSTRAINT "FoodOrder_foodListingId_fkey" FOREIGN KEY ("foodListingId") REFERENCES "FoodListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_raterId_fkey" FOREIGN KEY ("raterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Rating" ADD CONSTRAINT "Rating_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Fair" ADD CONSTRAINT "Fair_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallApplication" ADD CONSTRAINT "StallApplication_fairId_fkey" FOREIGN KEY ("fairId") REFERENCES "Fair"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallApplication" ADD CONSTRAINT "StallApplication_repId_fkey" FOREIGN KEY ("repId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookRental" ADD CONSTRAINT "BookRental_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookRental" ADD CONSTRAINT "BookRental_renterId_fkey" FOREIGN KEY ("renterId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapPost" ADD CONSTRAINT "SwapPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapParticipant" ADD CONSTRAINT "SwapParticipant_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "SwapCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapParticipant" ADD CONSTRAINT "SwapParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WishlistItem" ADD CONSTRAINT "WishlistItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NeedRequest" ADD CONSTRAINT "NeedRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NeedReply" ADD CONSTRAINT "NeedReply_needRequestId_fkey" FOREIGN KEY ("needRequestId") REFERENCES "NeedRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NeedReply" ADD CONSTRAINT "NeedReply_responderId_fkey" FOREIGN KEY ("responderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_payerId_fkey" FOREIGN KEY ("payerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_earnerId_fkey" FOREIGN KEY ("earnerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_adjustmentForId_fkey" FOREIGN KEY ("adjustmentForId") REFERENCES "Payment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderGroupMember" ADD CONSTRAINT "OrderGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "OrderGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BulkOrder" ADD CONSTRAINT "BulkOrder_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "OrderGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StallPreOrderItem" ADD CONSTRAINT "StallPreOrderItem_preOrderId_fkey" FOREIGN KEY ("preOrderId") REFERENCES "StallPreOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
