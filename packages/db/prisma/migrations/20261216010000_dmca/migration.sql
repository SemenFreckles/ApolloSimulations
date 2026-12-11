CREATE TABLE "DmcaRequest" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "organization" TEXT NOT NULL DEFAULT '',
    "work" TEXT NOT NULL,
    "urls" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DmcaRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DmcaRequest_status_createdAt_idx" ON "DmcaRequest"("status", "createdAt");
