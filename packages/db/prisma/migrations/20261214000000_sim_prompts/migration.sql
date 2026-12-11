-- CreateEnum
CREATE TYPE "SimGenre" AS ENUM ('HISTORICAL', 'SCIFI', 'FANTASY', 'PARTY', 'HORROR', 'SPORTS', 'SLICE_OF_LIFE', 'MYSTERY', 'OTHER');

-- CreateEnum
CREATE TYPE "SimMode" AS ENUM ('PUBLIC', 'PRIVATE', 'BOTH');

-- CreateEnum
CREATE TYPE "SimPromptStatus" AS ENUM ('LIVE', 'DELETED', 'REMOVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReportTarget" ADD VALUE 'PROMPT';
ALTER TYPE "ReportTarget" ADD VALUE 'PROMPT_COMMENT';

-- AlterTable
ALTER TABLE "Notification" ADD COLUMN     "promptId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "romeAccess" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "SimPrompt" (
    "id" TEXT NOT NULL,
    "creatorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "logline" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "genre" "SimGenre" NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "era" TEXT NOT NULL DEFAULT '',
    "place" TEXT NOT NULL DEFAULT '',
    "mode" "SimMode" NOT NULL,
    "rating" "Rating" NOT NULL,
    "coverKey" TEXT,
    "parentId" TEXT,
    "contentHash" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "SimPromptStatus" NOT NULL DEFAULT 'LIVE',
    "statusReason" TEXT NOT NULL DEFAULT '',
    "commentsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "pinnedCommentId" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "isSeed" BOOLEAN NOT NULL DEFAULT false,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "commentCount" INTEGER NOT NULL DEFAULT 0,
    "remixCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SimPrompt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimPromptDraft" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "logline" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "genre" "SimGenre" NOT NULL DEFAULT 'OTHER',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "era" TEXT NOT NULL DEFAULT '',
    "place" TEXT NOT NULL DEFAULT '',
    "mode" "SimMode" NOT NULL DEFAULT 'BOTH',
    "rating" "Rating" NOT NULL DEFAULT 'EVERYONE',
    "coverKey" TEXT,
    "remixOfId" TEXT,
    "sections" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SimPromptDraft_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimPromptLike" (
    "userId" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimPromptLike_pkey" PRIMARY KEY ("userId","promptId")
);

-- CreateTable
CREATE TABLE "SimPromptComment" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "parentId" TEXT,
    "body" TEXT NOT NULL,
    "hidden" BOOLEAN NOT NULL DEFAULT false,
    "likeCount" INTEGER NOT NULL DEFAULT 0,
    "editedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimPromptComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SimPromptCommentLike" (
    "userId" TEXT NOT NULL,
    "commentId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimPromptCommentLike_pkey" PRIMARY KEY ("userId","commentId")
);

-- CreateTable
CREATE TABLE "SimPromptView" (
    "id" TEXT NOT NULL,
    "promptId" TEXT NOT NULL,
    "viewerKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SimPromptView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SimPrompt_status_publishedAt_idx" ON "SimPrompt"("status", "publishedAt");

-- CreateIndex
CREATE INDEX "SimPrompt_creatorId_publishedAt_idx" ON "SimPrompt"("creatorId", "publishedAt");

-- CreateIndex
CREATE INDEX "SimPrompt_parentId_idx" ON "SimPrompt"("parentId");

-- CreateIndex
CREATE INDEX "SimPrompt_genre_status_idx" ON "SimPrompt"("genre", "status");

-- CreateIndex
CREATE INDEX "SimPromptDraft_ownerId_updatedAt_idx" ON "SimPromptDraft"("ownerId", "updatedAt");

-- CreateIndex
CREATE INDEX "SimPromptLike_promptId_createdAt_idx" ON "SimPromptLike"("promptId", "createdAt");

-- CreateIndex
CREATE INDEX "SimPromptComment_promptId_createdAt_idx" ON "SimPromptComment"("promptId", "createdAt");

-- CreateIndex
CREATE INDEX "SimPromptView_promptId_viewerKey_createdAt_idx" ON "SimPromptView"("promptId", "viewerKey", "createdAt");

-- CreateIndex
CREATE INDEX "SimPromptView_promptId_createdAt_idx" ON "SimPromptView"("promptId", "createdAt");

-- AddForeignKey
ALTER TABLE "SimPrompt" ADD CONSTRAINT "SimPrompt_creatorId_fkey" FOREIGN KEY ("creatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPrompt" ADD CONSTRAINT "SimPrompt_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "SimPrompt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptDraft" ADD CONSTRAINT "SimPromptDraft_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptLike" ADD CONSTRAINT "SimPromptLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptLike" ADD CONSTRAINT "SimPromptLike_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "SimPrompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptComment" ADD CONSTRAINT "SimPromptComment_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "SimPrompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptComment" ADD CONSTRAINT "SimPromptComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptComment" ADD CONSTRAINT "SimPromptComment_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "SimPromptComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptCommentLike" ADD CONSTRAINT "SimPromptCommentLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptCommentLike" ADD CONSTRAINT "SimPromptCommentLike_commentId_fkey" FOREIGN KEY ("commentId") REFERENCES "SimPromptComment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SimPromptView" ADD CONSTRAINT "SimPromptView_promptId_fkey" FOREIGN KEY ("promptId") REFERENCES "SimPrompt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Immutability guard ───────────────────────────────────────────
-- A published prompt's content can never be edited. This trigger rejects any UPDATE that
-- would change a locked column, whoever issues it: the application, admin tooling, or a
-- person at a SQL console. Rows may still be soft-deleted (status) and their counters and
-- comment settings may change. A prompt is taken down by changing its status, never its text.
CREATE OR REPLACE FUNCTION sim_prompt_lock() RETURNS trigger AS $$
DECLARE
  changed text := NULL;
BEGIN
  IF NEW."id"          IS DISTINCT FROM OLD."id"          THEN changed := 'id';
  ELSIF NEW."creatorId"   IS DISTINCT FROM OLD."creatorId"   THEN changed := 'creatorId';
  ELSIF NEW."title"       IS DISTINCT FROM OLD."title"       THEN changed := 'title';
  ELSIF NEW."logline"     IS DISTINCT FROM OLD."logline"     THEN changed := 'logline';
  ELSIF NEW."body"        IS DISTINCT FROM OLD."body"        THEN changed := 'body';
  ELSIF NEW."genre"       IS DISTINCT FROM OLD."genre"       THEN changed := 'genre';
  ELSIF NEW."tags"        IS DISTINCT FROM OLD."tags"        THEN changed := 'tags';
  ELSIF NEW."era"         IS DISTINCT FROM OLD."era"         THEN changed := 'era';
  ELSIF NEW."place"       IS DISTINCT FROM OLD."place"       THEN changed := 'place';
  ELSIF NEW."mode"        IS DISTINCT FROM OLD."mode"        THEN changed := 'mode';
  ELSIF NEW."rating"      IS DISTINCT FROM OLD."rating"      THEN changed := 'rating';
  ELSIF NEW."coverKey"    IS DISTINCT FROM OLD."coverKey"    THEN changed := 'coverKey';
  ELSIF NEW."parentId"    IS DISTINCT FROM OLD."parentId"    THEN changed := 'parentId';
  ELSIF NEW."contentHash" IS DISTINCT FROM OLD."contentHash" THEN changed := 'contentHash';
  ELSIF NEW."publishedAt" IS DISTINCT FROM OLD."publishedAt" THEN changed := 'publishedAt';
  END IF;
  IF changed IS NOT NULL THEN
    RAISE EXCEPTION 'SimPrompt % is published and immutable: "%" cannot be changed', OLD."id", changed
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sim_prompt_lock
  BEFORE UPDATE ON "SimPrompt"
  FOR EACH ROW EXECUTE FUNCTION sim_prompt_lock();
