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

-- CreateIndex
CREATE INDEX "SwapPost_userId_idx" ON "SwapPost"("userId");

-- CreateIndex
CREATE INDEX "SwapPost_status_idx" ON "SwapPost"("status");

-- CreateIndex
CREATE INDEX "SwapParticipant_cycleId_idx" ON "SwapParticipant"("cycleId");

-- CreateIndex
CREATE INDEX "SwapParticipant_userId_idx" ON "SwapParticipant"("userId");

-- AddForeignKey
ALTER TABLE "SwapPost" ADD CONSTRAINT "SwapPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapParticipant" ADD CONSTRAINT "SwapParticipant_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "SwapCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapParticipant" ADD CONSTRAINT "SwapParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
