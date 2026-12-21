-- Wings and Amenities are removed (ADR CM-0061): a site entry's location
-- can only be one of the Project's Locations now.
--
-- Business effect: every worksheet, equipment usage sheet and hindrance that pointed at a Wing (with its
-- Floors and Units), an Amenity or a Common Development keeps its row but
-- loses its location, as the owner chose. Entries on a Location keep it.
-- `updated_at` is left as it was: nobody edited the entry.
--
-- Schemas: changes construction_site_work only (ADR-0030); one audit event per entry
-- records the location it had (shared kernel audit log).

-- 1. Worksheets.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'worksheet', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_site_work"."worksheets" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_site_work"."worksheets"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');

-- 2. Equipment usage sheets.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'equipment_usage_sheet', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_site_work"."equipment_usage_sheets" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_site_work"."equipment_usage_sheets"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');

-- 3. Hindrances.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'hindrance', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_site_work"."hindrances" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_site_work"."hindrances"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');
