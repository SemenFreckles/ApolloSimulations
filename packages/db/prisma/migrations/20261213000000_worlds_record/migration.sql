-- CreateTable
CREATE TABLE "WorldsRecord" (
    "ns" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorldsRecord_pkey" PRIMARY KEY ("ns","key")
);
