-- Amenities and Common Developments are removed (ADR CM-0061).
--
-- Business effect: the Masters → Amenities list, seeded and added rows
-- alike, and which Projects each was assigned to, are deleted. Site
-- entries that were located at one lost that location in the earlier
-- migrations of this change.
--
-- Schemas: changes construction_masters only (ADR-0030). One audit event
-- per Company (shared kernel audit log) keeps the list and the
-- assignments. No other schema has a foreign key, view or index on these
-- tables.

-- 1. Keep a record of what goes.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), d."workspace_id", 'system', 'amenities.removed', 'workspace', d."workspace_id",
       jsonb_build_object(
         'developments', count(*),
         'rows', jsonb_agg(
           to_jsonb(d) || jsonb_build_object(
             'projectIds', COALESCE((
               SELECT jsonb_agg(dp."project_id")
                 FROM "construction_masters"."development_projects" dp
                WHERE dp."development_id" = d."id"), '[]'::jsonb))
           ORDER BY d."kind", d."name")),
       '{}'::jsonb,
       now()
  FROM "construction_masters"."development_types" d
 GROUP BY d."workspace_id";

-- 2. The tables and their enum.
DROP TABLE "construction_masters"."development_projects";
DROP TABLE "construction_masters"."development_types";
DROP TYPE "construction_masters"."development_kind";
