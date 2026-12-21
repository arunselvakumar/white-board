-- Wings, Amenities and Bookings are removed (ADR CM-0061), so the Company
-- settings that named them go.
--
-- Business effect: Roles lose their permission rows for the Create Wing
-- (`projects.wings`), Amenities (`masters.amenities`), Common
-- Developments (`masters.common_developments`) and Booking Details
-- (`sales.bookings`) menus, and the backdated-entry policy loses its
-- Booking rule. Nothing else on a Role or the policy changes.
--
-- Schemas: changes construction_organization only (ADR-0030). An audit
-- event per Role and per policy keeps what was removed.

-- 1. Role permissions.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), r."workspace_id", 'system', 'role.removed_menus_dropped', 'role', r."role_id"::text,
       jsonb_build_object('menus', jsonb_object_agg(r."menu", r."flags")),
       '{}'::jsonb,
       now()
  FROM "construction_organization"."role_menu_permissions" r
 WHERE r."menu" IN ('projects.wings', 'masters.amenities', 'masters.common_developments', 'sales.bookings')
 GROUP BY r."workspace_id", r."role_id";

DELETE FROM "construction_organization"."role_menu_permissions"
 WHERE "menu" IN ('projects.wings', 'masters.amenities', 'masters.common_developments', 'sales.bookings');

-- 2. The backdated-entry policy's Booking rule.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), p."workspace_id", 'system', 'backdated_policy.booking_rule_dropped', 'backdated_entry_policy', p."id"::text,
       jsonb_build_object('booking', p."modules"->'booking'),
       '{}'::jsonb,
       now()
  FROM "construction_organization"."backdated_entry_policies" p
 WHERE p."modules" ? 'booking';

UPDATE "construction_organization"."backdated_entry_policies"
   SET "modules" = "modules" - 'booking'
 WHERE "modules" ? 'booking';
