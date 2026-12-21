-- Wings are removed (ADR CM-0061): Phases, Wings, Floors and Units go, and
-- every Project is laid out in Locations.
--
-- Business effect: each Project's Phases, Wings (type, floor
-- configuration), Floors and Units are deleted. Site entries that pointed
-- at them lost that location in the earlier migrations of this change.
-- The Wings, Amenities and Bookings modules no longer exist, so their
-- hidden-tile rows and places in members' tile order go too.
--
-- Schemas: changes construction_projects only (ADR-0030). One audit event
-- per Company (shared kernel audit log) keeps its Phases and Wings with
-- their Floors and Units. No other schema has a foreign key, view or
-- index on these tables.

-- 1. Keep a record of what goes.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), p."workspace_id", 'system', 'wings.removed', 'workspace', p."workspace_id",
       jsonb_build_object(
         'phases', count(*),
         'rows', jsonb_agg(
           to_jsonb(p) || jsonb_build_object(
             'wings', COALESCE((
               SELECT jsonb_agg(
                        to_jsonb(w) || jsonb_build_object(
                          'floors', COALESCE((
                            SELECT jsonb_agg(
                                     to_jsonb(f) || jsonb_build_object(
                                       'units', COALESCE((
                                         SELECT jsonb_agg(to_jsonb(u) ORDER BY u."position")
                                           FROM "construction_projects"."units" u
                                          WHERE u."floor_id" = f."id"), '[]'::jsonb))
                                     ORDER BY f."level" DESC)
                              FROM "construction_projects"."floors" f
                             WHERE f."wing_id" = w."id"), '[]'::jsonb))
                        ORDER BY w."position")
                 FROM "construction_projects"."wings" w
                WHERE w."phase_id" = p."id"), '[]'::jsonb))
           ORDER BY p."project_id", p."position")),
       '{}'::jsonb,
       now()
  FROM "construction_projects"."phases" p
 GROUP BY p."workspace_id";

-- 2. The tables and their enums.
DROP TABLE "construction_projects"."units";
DROP TABLE "construction_projects"."floors";
DROP TABLE "construction_projects"."wings";
DROP TABLE "construction_projects"."phases";

DROP TYPE "construction_projects"."floor_kind";
DROP TYPE "construction_projects"."wing_type";

-- 3. Modules that no longer exist.
DELETE FROM "construction_projects"."hidden_modules"
 WHERE "module_key" IN ('wings', 'amenities', 'bookings');

UPDATE "construction_projects"."member_preferences"
   SET "tile_order" = array_remove(array_remove(array_remove("tile_order", 'wings'), 'amenities'), 'bookings')
 WHERE "tile_order" && ARRAY['wings', 'amenities', 'bookings'];
