-- Sales Units and Bookings are removed with Wings (ADR CM-0061).
--
-- Business effect: every booking, its status history and its Booking Form
-- and photos, and every Unit's sales details (type, areas, unavailable)
-- are deleted. Inquiries stay with their history, follow-ups, tasks and
-- files; they lose the Wing they were interested in (the unit type in
-- words stays) and the unit and booking a Converted inquiry pointed at.
-- Converted inquiries stay Converted.
--
-- The stored files of deleted booking documents are not removed from
-- storage here; nothing points at them any more.
--
-- Schemas: changes construction_sales only (ADR-0030). Audit events (shared
-- kernel audit log) keep each booking with its history, each Company's unit
-- sales details, and each inquiry's lost links.

-- 1. Keep a record of what goes.
INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), b."workspace_id", 'system', 'booking.removed_with_wings', 'booking', b."id"::text,
       to_jsonb(b) || jsonb_build_object(
         'events', COALESCE((SELECT jsonb_agg(to_jsonb(e) ORDER BY e."occurred_at")
                               FROM "construction_sales"."booking_events" e
                              WHERE e."booking_id" = b."id"), '[]'::jsonb),
         'files', COALESCE((SELECT jsonb_agg(jsonb_build_object('role', f."role", 'fileName', f."file_name", 'fileKey', f."file_key"))
                              FROM "construction_sales"."document_files" f
                             WHERE f."document_type" = 'booking' AND f."document_id" = b."id"), '[]'::jsonb)),
       '{}'::jsonb,
       now()
  FROM "construction_sales"."bookings" b;

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), u."workspace_id", 'system', 'unit_profiles.removed_with_wings', 'workspace', u."workspace_id",
       jsonb_build_object('unitProfiles', count(*), 'rows', jsonb_agg(to_jsonb(u) ORDER BY u."project_id", u."wing_id")),
       '{}'::jsonb,
       now()
  FROM "construction_sales"."unit_profiles" u
 GROUP BY u."workspace_id";

INSERT INTO "construction_organization"."audit_events"
    ("id", "workspace_id", "actor_user_id", "action", "entity_type", "entity_id", "before", "after", "occurred_at")
SELECT gen_random_uuid(), i."workspace_id", 'system', 'inquiry.wing_and_booking_links_removed', 'inquiry', i."id"::text,
       jsonb_build_object('interestedWingId', i."interested_wing_id",
                          'convertedUnitId', i."converted_unit_id",
                          'convertedBookingId', i."converted_booking_id"),
       jsonb_build_object('interestedWingId', null, 'convertedUnitId', null, 'convertedBookingId', null),
       now()
  FROM "construction_sales"."inquiries" i
 WHERE i."interested_wing_id" IS NOT NULL
    OR i."converted_unit_id" IS NOT NULL
    OR i."converted_booking_id" IS NOT NULL;

-- 2. Booking files, then bookings and unit sales details.
DELETE FROM "construction_sales"."document_files" WHERE "document_type" = 'booking';

DROP TABLE "construction_sales"."booking_events";
DROP TABLE "construction_sales"."bookings";
DROP TABLE "construction_sales"."unit_profiles";

DROP TYPE "construction_sales"."booking_status";
DROP TYPE "construction_sales"."area_unit";
DROP TYPE "construction_sales"."unavailable_reason";

-- 3. Inquiries keep only the unit type in words.
ALTER TABLE "construction_sales"."inquiries"
  DROP COLUMN "interested_wing_id",
  DROP COLUMN "converted_unit_id",
  DROP COLUMN "converted_booking_id";

-- 4. Files belong to inquiries only: Visiting Card and photos.
ALTER TYPE "construction_sales"."document_type" RENAME TO "document_type_old";
CREATE TYPE "construction_sales"."document_type" AS ENUM ('inquiry');
ALTER TABLE "construction_sales"."document_files"
  ALTER COLUMN "document_type" TYPE "construction_sales"."document_type"
  USING ("document_type"::text::"construction_sales"."document_type");
DROP TYPE "construction_sales"."document_type_old";

ALTER TYPE "construction_sales"."file_role" RENAME TO "file_role_old";
CREATE TYPE "construction_sales"."file_role" AS ENUM ('visiting_card', 'photo');
ALTER TABLE "construction_sales"."document_files"
  ALTER COLUMN "role" TYPE "construction_sales"."file_role"
  USING ("role"::text::"construction_sales"."file_role");
DROP TYPE "construction_sales"."file_role_old";
