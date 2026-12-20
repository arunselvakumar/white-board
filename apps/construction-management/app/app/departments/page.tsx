import type { Metadata } from "next";

import { viewerMenuAccess } from "@/app/app/_lib/viewer-menu";
import { NoAccess } from "@/components/no-access";
import { MANAGE_DEPARTMENTS, visibleDepartments } from "@/lib/departments-nav";
import { opens } from "@/lib/menu-access";

import { DepartmentPage } from "./_components/department-page";

export const metadata: Metadata = { title: "Departments" };

/**
 * Departments (ADR CM-0046): a card per department the viewer may open,
 * Human Resources and Marketing when the Role opens one of their screens,
 * then Manage Departments with Departments Read (ADR CM-0049).
 */
export default async function DepartmentsPage() {
  const access = await viewerMenuAccess();
  const departments = visibleDepartments(access);
  const canManage = opens(access, MANAGE_DEPARTMENTS.needs);
  if (departments.length === 0 && !canManage)
    return <NoAccess what="Departments" />;
  return (
    <DepartmentPage
      title="Departments"
      meta="Your Company's departments and their screens."
      groups={[
        {
          sections: [
            ...departments.map(
              ({ department: { href, label, description, icon } }) => ({
                href,
                label,
                description,
                icon,
              }),
            ),
            ...(canManage ? [MANAGE_DEPARTMENTS] : []),
          ],
        },
      ]}
    />
  );
}
