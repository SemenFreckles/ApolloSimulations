-- Launch prep M2: private beta (invite codes, waitlist), demo-account label, "notify me when enterable".

CREATE TABLE "InviteCode" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "label" TEXT NOT NULL DEFAULT '',
  "batch" TEXT NOT NULL DEFAULT '',
  "maxUses" INTEGER NOT NULL DEFAULT 1,
  "uses" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3),
  "disabledAt" TIMESTAMP(3),
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InviteCode_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InviteCode_code_key" ON "InviteCode"("code");
CREATE INDEX "InviteCode_batch_idx" ON "InviteCode"("batch");

CREATE TABLE "WaitlistEntry" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "invitedAt" TIMESTAMP(3),
  "inviteCodeId" TEXT,
  CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WaitlistEntry_email_key" ON "WaitlistEntry"("email");
CREATE UNIQUE INDEX "WaitlistEntry_inviteCodeId_key" ON "WaitlistEntry"("inviteCodeId");
CREATE INDEX "WaitlistEntry_invitedAt_createdAt_idx" ON "WaitlistEntry"("invitedAt", "createdAt");
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_inviteCodeId_fkey" FOREIGN KEY ("inviteCodeId") REFERENCES "InviteCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "User" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "accessAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "inviteCodeId" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_inviteCodeId_fkey" FOREIGN KEY ("inviteCodeId") REFERENCES "InviteCode"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Everyone who already has an account keeps it.
UPDATE "User" SET "accessAt" = "createdAt";
-- Accounts the seed scripts made are example accounts.
UPDATE "User" SET "isDemo" = true WHERE "email" LIKE '%@seed.apollo.local' OR "email" IN ('nova@apollo.local', 'kepler@apollo.local', 'luna@apollo.local');

CREATE TABLE "EnterInterest" (
  "promptId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EnterInterest_pkey" PRIMARY KEY ("promptId", "userId")
);
CREATE INDEX "EnterInterest_userId_idx" ON "EnterInterest"("userId");
ALTER TABLE "EnterInterest" ADD CONSTRAINT "EnterInterest_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "SimPrompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EnterInterest" ADD CONSTRAINT "EnterInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A counter, like likeCount: not one of the locked columns.
ALTER TABLE "SimPrompt" ADD COLUMN "wantCount" INTEGER NOT NULL DEFAULT 0;
