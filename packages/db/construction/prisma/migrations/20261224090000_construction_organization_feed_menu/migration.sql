-- Feed (ADR CM-0080 §2): Read on the new Feed menu (`reporting.feed`) for
-- every live Role that has Project View, the default ones and a Company's
-- own alike. The Feed gathers what those Roles already see on each of their
-- Projects' Activity, so nobody sees more than before.
-- Touches construction_organization only (ADR-0030).
--
-- Flag bits (src/shared-kernel/access/flags.ts): read 2.

INSERT INTO "construction_organization"."role_menu_permissions"
    ("workspace_id", "role_id", "menu", "flags", "updated_by")
SELECT p."workspace_id", p."role_id", 'reporting.feed', 2, 'system'
  FROM "construction_organization"."role_menu_permissions" p
  JOIN "construction_organization"."roles" r ON r."id" = p."role_id"
 WHERE p."menu" = 'projects.project'
   AND (p."flags" & 2) <> 0
   AND r."deleted_at" IS NULL
ON CONFLICT ("role_id", "menu") DO UPDATE
   SET "flags" = "construction_organization"."role_menu_permissions"."flags" | EXCLUDED."flags",
       "updated_at" = now(),
       "updated_by" = 'system';
