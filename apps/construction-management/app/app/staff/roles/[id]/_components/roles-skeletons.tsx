import { FormSkeleton } from "@repo/ui/components/skeleton-kit";

import { FormPageSkeleton } from "@/app/app/_components/masters/masters-skeletons";
import { PermissionMatrixSkeleton } from "@/app/app/staff/roles/[id]/_components/permissions-skeletons";
import { ROLES_PATH } from "@/lib/staff-nav";

/** Edit Role while it loads: name and description, then its matrix. */
export function RoleFormSkeleton() {
  return (
    <FormPageSkeleton
      back={{ label: "Role Management", href: ROLES_PATH }}
      meta
      className="max-w-7xl"
    >
      <div className="space-y-6">
        <div className="bg-card rounded-xl border p-4 sm:p-5">
          <FormSkeleton
            className="max-w-2xl"
            actions={0}
            label="Loading Role"
            fields={[{ label: "Role name" }, { label: "Description" }]}
          />
        </div>
        <section className="space-y-2">
          <h2 className="font-semibold">Permission Matrix</h2>
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_17rem]">
            <PermissionMatrixSkeleton label="Loading the Role's permissions" />
          </div>
        </section>
      </div>
    </FormPageSkeleton>
  );
}
