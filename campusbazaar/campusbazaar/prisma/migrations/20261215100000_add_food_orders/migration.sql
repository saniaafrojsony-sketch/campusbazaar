-- Food pre-orders: quantity, price snapshot, 6-digit handover code and status.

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

CREATE UNIQUE INDEX "FoodOrder_handoverCode_key" ON "FoodOrder"("handoverCode");
CREATE INDEX "FoodOrder_studentId_idx" ON "FoodOrder"("studentId");
CREATE INDEX "FoodOrder_sellerId_pickupStart_idx" ON "FoodOrder"("sellerId", "pickupStart");
CREATE INDEX "FoodOrder_status_idx" ON "FoodOrder"("status");

ALTER TABLE "FoodOrder" ADD CONSTRAINT "FoodOrder_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FoodOrder" ADD CONSTRAINT "FoodOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FoodOrder" ADD CONSTRAINT "FoodOrder_foodListingId_fkey" FOREIGN KEY ("foodListingId") REFERENCES "FoodListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
