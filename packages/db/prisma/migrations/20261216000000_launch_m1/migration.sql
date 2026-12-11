-- Launch prep, milestone 1: per-account feature flags, legal acceptances, birth date, and
-- readable prompt URLs.

CREATE TABLE "UserFlag" (
    "userId" TEXT NOT NULL,
    "flag" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL,
    "setById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserFlag_pkey" PRIMARY KEY ("userId","flag")
);
CREATE INDEX "UserFlag_flag_idx" ON "UserFlag"("flag");
ALTER TABLE "UserFlag" ADD CONSTRAINT "UserFlag_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The Rome-only switch becomes an ordinary override.
INSERT INTO "UserFlag" ("userId", "flag", "enabled") SELECT "id", 'ROME_SIM', true FROM "User" WHERE "romeAccess";
ALTER TABLE "User" DROP COLUMN "romeAccess";
ALTER TABLE "User" ADD COLUMN "birthDate" DATE;

CREATE TABLE "LegalAcceptance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "doc" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LegalAcceptance_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LegalAcceptance_userId_doc_version_key" ON "LegalAcceptance"("userId", "doc", "version");
ALTER TABLE "LegalAcceptance" ADD CONSTRAINT "LegalAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Readable URLs. Existing prompts are given a slug once, here; from now on the slug is set
-- at publishing and is locked like the rest of the prompt. The lock is lifted only for the
-- length of this migration, and only this new column is written.
ALTER TABLE "SimPrompt" ADD COLUMN "slug" TEXT;
ALTER TABLE "SimPrompt" DISABLE TRIGGER sim_prompt_lock;
UPDATE "SimPrompt" SET "slug" =
  COALESCE(NULLIF(trim(both '-' from left(regexp_replace(lower("title"), '[^a-z0-9]+', '-', 'g'), 60)), ''), 'prompt')
  || '-' || substr(md5("id"), 1, 5);
ALTER TABLE "SimPrompt" ENABLE TRIGGER sim_prompt_lock;
ALTER TABLE "SimPrompt" ALTER COLUMN "slug" SET NOT NULL;
CREATE UNIQUE INDEX "SimPrompt_slug_key" ON "SimPrompt"("slug");

CREATE OR REPLACE FUNCTION sim_prompt_lock() RETURNS trigger AS $$
DECLARE
  changed text := NULL;
BEGIN
  IF NEW."id"          IS DISTINCT FROM OLD."id"          THEN changed := 'id';
  ELSIF NEW."creatorId"   IS DISTINCT FROM OLD."creatorId"   THEN changed := 'creatorId';
  ELSIF NEW."slug"        IS DISTINCT FROM OLD."slug"        THEN changed := 'slug';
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
