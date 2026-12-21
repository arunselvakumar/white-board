-- Wings and Amenities are removed (ADR CM-0061): a site entry's location
-- can only be one of the Project's Locations now.
--
-- Business effect: every purchase request, purchase order, material request, stock entry and stock movement that pointed at a Wing (with its
-- Floors and Units), an Amenity or a Common Development keeps its row but
-- loses its location, as the owner chose. Entries on a Location keep it.
-- `updated_at` is left as it was: nobody edited the entry.
--
-- Schemas: changes construction_procurement only (ADR-0030); one audit event per entry
-- records the location it had (shared kernel audit log).

-- 1. Purchase requests.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'purchase_request', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_procurement"."purchase_requests" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_procurement"."purchase_requests"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');

-- 2. Purchase orders.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'purchase_order', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_procurement"."purchase_orders" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_procurement"."purchase_orders"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');

-- 3. Material requests.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'material_request', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_procurement"."material_requests" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_procurement"."material_requests"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');

-- 4. Stock entries.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'stock_entry', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_procurement"."stock_entries" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_procurement"."stock_entries"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');

-- 5. Stock movements.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), t."workspace_id", 'system', 'site_location.cleared', 'stock_movement', t."id"::text,
       jsonb_build_object('siteLocation', t."site_location"),
       jsonb_build_object('siteLocation', null),
       now()
  FROM "construction_procurement"."stock_movements" t
 WHERE t."site_location"->>'type' IN ('wing', 'amenity', 'common_development');

UPDATE "construction_procurement"."stock_movements"
   SET "site_location" = NULL
 WHERE "site_location"->>'type' IN ('wing', 'amenity', 'common_development');
