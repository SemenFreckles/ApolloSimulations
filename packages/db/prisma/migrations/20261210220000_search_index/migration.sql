-- Full-text search over title + description (queried with raw SQL in apps/web/src/lib/queries.ts)
CREATE INDEX "Game_search_idx" ON "Game" USING GIN (to_tsvector('english', "title" || ' ' || "description"));
