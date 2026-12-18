-- AlterEnum
ALTER TYPE "group_kind" ADD VALUE 'sub_team';

-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "parent_id" TEXT;

-- CreateIndex
CREATE INDEX "groups_parent_id_idx" ON "groups"("parent_id");

-- AddForeignKey
ALTER TABLE "groups" ADD CONSTRAINT "groups_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- Rule 76 (since 2026-12-18, the vault's item "let hub teams have sub-teams, one level deep"): a
-- sub-team has a parent, a national team or a local group, and nothing else has one. Compared as
-- text: the enum's new value is not usable before this migration's transaction ends.
ALTER TABLE "groups" ADD CONSTRAINT "groups_sub_team_parent"
  CHECK (("kind"::text = 'sub_team') = ("parent_id" IS NOT NULL));

-- Whoever becomes a member of a sub-team becomes a member of its parent at the same moment, a
-- trial team member where they are one in the sub-team: a row made as a member's, or one that
-- becomes a member's (an application to the parent that waited, or was rejected, is settled
-- with that); none where they were one already. As with "member_since", the line that they
-- joined and "team_followers", code that makes a membership writes none of it. What ends the
-- parent's membership ends the sub-teams' with it (`ending`, data/memberships.ts).
CREATE FUNCTION sub_team_parents() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.status <> 'member' OR (TG_OP = 'UPDATE' AND OLD.status = 'member') THEN
    RETURN NULL;
  END IF;
  INSERT INTO memberships (id, user_id, group_id, status, trial, decided_at, updated_at)
    SELECT gen_random_uuid()::text, NEW.user_id, g.parent_id, 'member', NEW.trial, now(), now()
    FROM groups g
    WHERE g.id = NEW.group_id AND g.parent_id IS NOT NULL
  ON CONFLICT (user_id, group_id) DO UPDATE
    SET status = 'member', trial = EXCLUDED.trial, decided_at = now(), decided_by_id = NULL,
      updated_at = now()
    WHERE memberships.status <> 'member';
  RETURN NULL;
END;
$$;

CREATE TRIGGER sub_team_parents AFTER INSERT OR UPDATE OF status ON "memberships"
  FOR EACH ROW EXECUTE FUNCTION sub_team_parents();

-- One level deep, under a national team or a local group (rule 76): a sub-team's parent is one
-- of those, and a team with sub-teams stays one of those. Compared as text, as above.
CREATE FUNCTION sub_team_parent_kind() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND NOT EXISTS (SELECT FROM groups g WHERE g.id = NEW.parent_id
      AND g.kind::text IN ('national_team', 'local_group')) THEN
    RAISE EXCEPTION 'a sub-team is part of a national team or a local group';
  END IF;
  IF NEW.kind::text NOT IN ('national_team', 'local_group')
      AND EXISTS (SELECT FROM groups g WHERE g.parent_id = NEW.id) THEN
    RAISE EXCEPTION 'a team with sub-teams is a national team or a local group';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER sub_team_parent_kind BEFORE INSERT OR UPDATE OF parent_id, kind ON "groups"
  FOR EACH ROW EXECUTE FUNCTION sub_team_parent_kind();
