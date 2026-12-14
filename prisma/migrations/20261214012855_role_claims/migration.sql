-- A team's members claim its open roles or apply for them, as whoever manages the team set it
-- for each (2026-12-14, Matilda's ask and Simon's word; the vault's item "let team members claim
-- or apply for open roles on the hub"; rule 73 of data/rules.ts).

-- How the members get a role: they claim it (false), as every new one starts, or apply for it.
-- Of the roles there were, those that several people may hold can be claimed at once; one for a
-- single person is by application until whoever manages its team says otherwise, as whoever
-- claims it first takes it for everyone.
ALTER TABLE "roles" ADD COLUMN "by_application" BOOLEAN NOT NULL DEFAULT false;
UPDATE "roles" SET "by_application" = true WHERE NOT "several";

-- The applications that wait: none was there. Keyed as a role's holders are: to the role with its
-- team, and to the applicant's membership of that team, each of which takes them with it.
CREATE TABLE "role_applications" (
    "id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "group_id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_applications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "role_applications_role_id_user_id_key" ON "role_applications"("role_id", "user_id");
CREATE INDEX "role_applications_user_id_group_id_idx" ON "role_applications"("user_id", "group_id");
CREATE INDEX "role_applications_group_id_idx" ON "role_applications"("group_id");
ALTER TABLE "role_applications" ADD CONSTRAINT "role_applications_role_id_group_id_fkey" FOREIGN KEY ("role_id", "group_id") REFERENCES "roles"("id", "group_id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_applications" ADD CONSTRAINT "role_applications_user_id_group_id_fkey" FOREIGN KEY ("user_id", "group_id") REFERENCES "memberships"("user_id", "group_id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TRIGGER history AFTER INSERT OR UPDATE OR DELETE ON "role_applications" FOR EACH ROW EXECUTE FUNCTION history_record();

-- The hub's lines that somebody claimed a role or gave one back. Values only.
ALTER TYPE "hub_line" ADD VALUE 'role_claimed';
ALTER TYPE "hub_line" ADD VALUE 'role_given_back';
