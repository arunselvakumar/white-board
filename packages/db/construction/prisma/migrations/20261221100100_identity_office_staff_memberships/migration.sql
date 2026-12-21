-- Office Staff become Employees (ADR CM-0061 §5): the Office Staff removed by
-- the previous migration no longer reach the Company.
--
-- Business effect: the `@repo/auth` membership (`identity.workspace_members`)
-- of each removed member's User in that Company is deleted, as an admin's
-- delete on Office Staff did. Their account and their other Companies are
-- untouched. The Owner's membership is never deleted, and neither is one
-- the User still holds through a live Team Member of the same Company.
--
-- Changes identity only; reads which members were removed from the
-- previous migration's audit events (ADR-0030).

DELETE FROM "identity"."workspace_members" wm
 USING "construction_organization"."audit_events" e,
       "construction_organization"."team_members" m
 WHERE e."action" = 'team_member.removed_office_staff'
   AND e."actor_user_id" = 'system'
   AND m."id"::text = e."entity_id"
   AND m."user_id" IS NOT NULL
   AND wm."workspace_id" = m."workspace_id"
   AND wm."user_id" = m."user_id"
   AND wm."role" <> 'owner'
   AND NOT EXISTS (
       SELECT 1 FROM "construction_organization"."team_members" live
        WHERE live."workspace_id" = m."workspace_id"
          AND live."user_id" = m."user_id"
          AND live."deleted_at" IS NULL);
