-- AlterTable
ALTER TABLE "groups" ADD COLUMN     "follows_id" TEXT;

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "follows_id" TEXT;

-- CreateIndex
CREATE INDEX "groups_follows_id_idx" ON "groups"("follows_id");

-- CreateIndex
CREATE INDEX "tasks_follows_id_idx" ON "tasks"("follows_id");

-- AddForeignKey
ALTER TABLE "groups" ADD CONSTRAINT "groups_follows_id_fkey" FOREIGN KEY ("follows_id") REFERENCES "groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_follows_id_fkey" FOREIGN KEY ("follows_id") REFERENCES "tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rule 67 (since 2026-12-15, Simon's ask): whoever becomes a member of a team is a member of each
-- of its projects that follow a template ("follows_id") and run, at the same moment: a row made
-- as a member's, or one that becomes a member's; none where they were one already. As with
-- "member_since" and the line that they joined, code that makes a membership writes none of
-- them. What ends a team's membership ends these with the rest (`ending`, data/memberships.ts).
CREATE FUNCTION team_followers() RETURNS trigger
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
    WHERE p.team_id = NEW.group_id AND p.follows_id IS NOT NULL AND p.ended IS NULL
  ON CONFLICT (user_id, group_id) DO UPDATE SET status = 'member', updated_at = now()
    WHERE memberships.status <> 'member';
  RETURN NULL;
END;
$$;

CREATE TRIGGER team_followers AFTER INSERT OR UPDATE OF status ON "memberships"
  FOR EACH ROW EXECUTE FUNCTION team_followers();
