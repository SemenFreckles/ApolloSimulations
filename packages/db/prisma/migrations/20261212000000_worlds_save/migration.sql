-- CreateTable
CREATE TABLE "WorldsSave" (
    "playerKey" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "meta" JSONB NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorldsSave_pkey" PRIMARY KEY ("playerKey","id")
);

-- CreateIndex
CREATE INDEX "WorldsSave_playerKey_createdAt_idx" ON "WorldsSave"("playerKey", "createdAt");
