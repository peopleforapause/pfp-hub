-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "for_new_groups" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "starter" BOOLEAN NOT NULL DEFAULT false;


-- Rule 67 (since 2026-12-15, Simon's ask): a local team's starter project is marked "starter",
-- and every member of its team is a member of it. Each project that follows a template was one.
-- A local group's follows nothing from now on: its lead changes it as any of its projects.
UPDATE "groups" SET "starter" = true WHERE "follows_id" IS NOT NULL;
UPDATE "tasks" SET "follows_id" = NULL
WHERE "group_id" IN (
  SELECT p."id" FROM "groups" p JOIN "groups" t ON t."id" = p."team_id"
  WHERE p."follows_id" IS NOT NULL AND t."kind" = 'local_group'
);
UPDATE "groups" p SET "follows_id" = NULL
FROM "groups" t
WHERE t."id" = p."team_id" AND p."follows_id" IS NOT NULL AND t."kind" = 'local_group';

-- Whoever becomes a member of a team becomes a member of each of its starter projects that
-- run, at the same moment, as before of those that followed a template.
CREATE OR REPLACE FUNCTION team_followers() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'member' OR (TG_OP = 'UPDATE' AND OLD.status = 'member') THEN
    RETURN NULL;
  END IF;
  INSERT INTO memberships (id, user_id, group_id, status, updated_at)
    SELECT gen_random_uuid()::text, NEW.user_id, p.id, 'member', now()
    FROM groups p
    WHERE p.team_id = NEW.group_id AND p.starter AND p.ended IS NULL
  ON CONFLICT (user_id, group_id) DO UPDATE SET status = 'member', updated_at = now()
    WHERE memberships.status <> 'member';
  RETURN NULL;
END;
$$;
