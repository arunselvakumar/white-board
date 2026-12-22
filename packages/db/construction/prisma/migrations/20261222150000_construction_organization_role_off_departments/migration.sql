-- A Role may switch a whole department off (ADR CM-0072).
--
-- Business effect: none until someone switches a department off. The list
-- starts empty for every Role, so everyone keeps the access they have, and
-- the version of the app still running while this is applied reads and
-- writes Roles as before.
--
-- Changes construction_organization only (ADR-0030).

ALTER TABLE "construction_organization"."roles"
    ADD COLUMN "off_departments" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
