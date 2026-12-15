-- The photo across the head of a project's or a team's page, which whoever edits its texts
-- uploads in its Manage (2026-12-14, Simon's feedback; the vault's item "let whoever manages a
-- hub project or team give its page a photo"; rule 74 of data/rules.ts). One a group at most,
-- which goes with it. No history: its bytes would stand there a second time
-- (prisma/history.test.ts), as a picture's would.
CREATE TABLE "page_photos" (
    "id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "type" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_photos_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "page_photos_group_id_key" ON "page_photos"("group_id");
ALTER TABLE "page_photos" ADD CONSTRAINT "page_photos_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
