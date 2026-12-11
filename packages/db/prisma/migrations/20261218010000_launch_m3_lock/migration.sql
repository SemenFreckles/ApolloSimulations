-- Launch prep M3: account deletion.
ALTER TABLE "User" ADD COLUMN "deletionRequestedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "deleteAfter" TIMESTAMP(3);
CREATE INDEX "User_status_deleteAfter_idx" ON "User"("status", "deleteAfter");

-- Published prompts can be DELETED, never EDITED.
-- When an account is erased its prompts are erased with it. Remixes other people made of
-- those prompts stay up. For that, the foreign key from a remix to its original becomes
-- ON DELETE SET NULL, and the immutability trigger gets ONE narrow exception: "parentId" may
-- change to NULL only when the row it pointed at no longer exists. The trigger itself then
-- records the old id in "deletedParentId", a column nothing else is allowed to write.
ALTER TABLE "SimPrompt" ADD COLUMN "deletedParentId" TEXT;
ALTER TABLE "SimPrompt" DROP CONSTRAINT "SimPrompt_parentId_fkey";
ALTER TABLE "SimPrompt" ADD CONSTRAINT "SimPrompt_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "SimPrompt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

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
  ELSIF NEW."contentHash" IS DISTINCT FROM OLD."contentHash" THEN changed := 'contentHash';
  ELSIF NEW."publishedAt" IS DISTINCT FROM OLD."publishedAt" THEN changed := 'publishedAt';
  ELSIF NEW."deletedParentId" IS DISTINCT FROM OLD."deletedParentId" THEN changed := 'deletedParentId';
  END IF;
  -- Checked on its own, after everything else, so the exception below can never carry
  -- another change through with it.
  IF changed IS NULL AND NEW."parentId" IS DISTINCT FROM OLD."parentId" THEN
    IF NEW."parentId" IS NULL AND NOT EXISTS (SELECT 1 FROM "SimPrompt" WHERE "id" = OLD."parentId") THEN
      NEW."deletedParentId" := OLD."parentId";
    ELSE
      changed := 'parentId';
    END IF;
  END IF;
  IF changed IS NOT NULL THEN
    RAISE EXCEPTION 'SimPrompt % is published and immutable: "%" cannot be changed', OLD."id", changed
      USING ERRCODE = 'restrict_violation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
