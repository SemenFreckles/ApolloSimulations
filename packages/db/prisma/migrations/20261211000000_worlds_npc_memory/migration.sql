-- CreateTable
CREATE TABLE "WorldsNpcMemory" (
    "playerKey" TEXT NOT NULL,
    "npcId" TEXT NOT NULL,
    "summary" TEXT NOT NULL DEFAULT '',
    "recent" JSONB NOT NULL DEFAULT '[]',
    "meetings" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorldsNpcMemory_pkey" PRIMARY KEY ("playerKey","npcId")
);
