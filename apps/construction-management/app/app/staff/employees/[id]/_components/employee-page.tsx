"use client";

import {
  useActiveCompany,
  useCompanyAuth,
} from "@repo/auth/construction/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";
import { Badge } from "@repo/ui/components/badge";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";
import { CalendarCheck, History, UserRound } from "lucide-react";

import { EmployeeFiles } from "@/app/app/staff/employees/_components/employee-files";
import {
  EmployeeForm,
  FormPage,
} from "@/app/app/staff/employees/_components/employee-form";
import {
  employeeFormDefaults,
  updateEmployeePayload,
  type EmployeeFormMode,
} from "@/app/app/staff/employees/_components/employee-form-schema";
import { projectsLabel } from "@/app/app/staff/employees/_components/employee-projects";
import { SignInBadge } from "@/app/app/staff/employees/_components/employee-sign-in";
import { ShareInviteDialog } from "@/app/app/staff/_components/share-invite-dialog";
import { formatDate } from "@/app/app/staff/employees/_components/transfer-history-sheet";
import { PersonAttendance } from "@/app/app/_components/person-attendance/person-attendance";
import { FormAlert } from "@/components/auth/form-alert";
import { RoleFieldset } from "@/components/view-only";
import { fieldForCode } from "@/lib/server-errors";
import { EMPLOYEES_PATH } from "@/lib/staff-nav";
import {
  employeeQuery,
  useResendEmployeeInvite,
  useUpdateEmployee,
  type EmployeeResponse,
} from "@/src/queries/employees";
import { employeeAttendanceQuery } from "@/src/queries/person-attendance";

import { EmployeeActivity } from "./employee-activity";
import { SetPasswordDialog, type PasswordOutcome } from "./set-password-dialog";

const TABS = ["details", "attendance", "activity"] as const;

/**
 * "Labour · Project and Execution", the Role and the Department it is under.
 * With several Roles (ADR CM-0070), "Safety Engineer (Safety), Labour
 * (Project and Execution)".
 */
export function roleLabel(employee: {
  role: { name: string };
  department: { name: string } | null;
  additionalRoles: readonly {
    name: string;
    department: { name: string } | null;
  }[];
}): string {
  const { role, department, additionalRoles } = employee;
  if (additionalRoles.length === 0)
    return department == null ? role.name : `${role.name} · ${department.name}`;
  return [{ name: role.name, department }, ...additionalRoles]
    .map((held) =>
      held.department == null
        ? held.name
        : `${held.name} (${held.department.name})`,
    )
    .join(", ");
}

function Meta({ employee }: { employee: EmployeeResponse }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {roleLabel(employee)} · {projectsLabel(employee.projects)}
      <SignInBadge signIn={employee.signIn} />
      {employee.isActive ? null : (
        <Badge variant="outline">
          Inactive
          {employee.leavingDate == null
            ? null
            : ` · Left ${formatDate(employee.leavingDate)}`}
        </Badge>
      )}
    </span>
  );
}

/**
 * An Employee's page (ADR CM-0055 §5, CM-0051): Details (Edit Employee's
 * form, with Photo & documents), Attendance and Activity, the tab kept in
 * the address (`?tab=activity`). Details stays mounted while another tab
 * shows, so typed changes survive a tab switch. Without `canUpdate` the
 * Details can only be read; the Owner's Employee is edited by the Owner
 * alone (ADR CM-0062 §4).
 */
export function EmployeePage({
  id,
  canUpdate,
  canAddCategory,
  timeZone,
  now,
}: {
  id: string;
  canUpdate: boolean;
  /** Labour Categories Create. */
  canAddCategory: boolean;
  /** The Company's. */
  timeZone: string;
  /** For stories: what "Today" is in the feed. */
  now?: Date;
}) {
  const { data } = useSuspenseQuery(employeeQuery(id));
  const { role } = useCompanyAuth();
  const canEdit = canUpdate && (!data.isOwner || role === "owner");
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("details"),
  );
  return (
    <FormPage
      title={canEdit ? `Edit ${data.name}` : data.name}
      watermark="Employees"
      meta={<Meta employee={data} />}
    >
      <Tabs
        value={tab}
        onValueChange={(next: (typeof TABS)[number]) => {
          void setTab(next === "details" ? null : next);
        }}
      >
        <TabsList>
          <TabsTrigger value="details">
            <UserRound aria-hidden="true" />
            Details
          </TabsTrigger>
          <TabsTrigger value="attendance">
            <CalendarCheck aria-hidden="true" />
            Attendance
          </TabsTrigger>
          <TabsTrigger value="activity">
            <History aria-hidden="true" />
            Activity
          </TabsTrigger>
        </TabsList>
        <TabsContent value="details" keepMounted className="pt-4">
          <EditEmployeeDetails
            employee={data}
            canUpdate={canEdit}
            canAddCategory={canAddCategory}
            timeZone={timeZone}
          />
        </TabsContent>
        <TabsContent value="attendance" className="pt-4">
          <PersonAttendance
            query={employeeAttendanceQuery(id)}
            emptyMessage="Days marked on the attendance sheet, or by Check-In, will show here."
          />
        </TabsContent>
        <TabsContent value="activity" className="pt-4">
          <EmployeeActivity employeeId={id} now={now} />
        </TabsContent>
      </Tabs>
    </FormPage>
  );
}

/** What Set password did, for the line under the sign-in status. */
function PasswordNotice({ outcome }: { outcome: PasswordOutcome }) {
  return outcome.passwordIgnored === "existing_account" ? (
    <p role="alert" className="bg-card rounded-lg border px-4 py-3 text-sm">
      Someone already signs in with this mobile or email, so we did not set the
      password. {outcome.name} got a Join Request instead.
    </p>
  ) : (
    <p
      role="status"
      className="bg-card text-muted-foreground rounded-lg border px-4 py-3 text-sm"
    >
      Password set. {outcome.name} signs in with their mobile or email and that
      password, and must change it the next time they sign in.
    </p>
  );
}

/** Edit Employee's files and form: the Employee page's Details tab. */
export function EditEmployeeDetails({
  employee,
  canUpdate,
  canAddCategory,
  timeZone,
}: {
  employee: EmployeeResponse;
  canUpdate: boolean;
  canAddCategory: boolean;
  timeZone: string;
}) {
  const update = useUpdateEmployee(employee.id);
  const resend = useResendEmployeeInvite(employee.id);
  const { company } = useActiveCompany();
  const [settingPassword, setSettingPassword] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [outcome, setOutcome] = useState<PasswordOutcome | null>(null);
  // Amounts and bank come back null without Financial on Employees.
  const mode: EmployeeFormMode = {
    showAmounts: employee.overtimeWagePerHour != null,
    showBank: employee.bank != null,
    hasSignIn: employee.canSignIn,
    isInactive: !employee.isActive,
    isOwner: employee.isOwner,
    timeZone,
  };
  const invitePath = employee.signIn?.invitePath ?? null;
  // The invitation goes to their email, or their mobile by SMS.
  const contact = employee.email ?? employee.mobile;
  const notice =
    outcome != null ? (
      <PasswordNotice outcome={outcome} />
    ) : resend.isSuccess ? (
      <p
        role="status"
        className="bg-card text-muted-foreground rounded-lg border px-4 py-3 text-sm"
      >
        Invitation sent again to {employee.name}.
      </p>
    ) : resend.error != null ? (
      <FormAlert message={fieldForCode(resend.error, {}).message} />
    ) : null;
  return (
    <div className="space-y-6">
      <EmployeeFiles employee={employee} canUpdate={canUpdate} />
      <RoleFieldset canUpdate={canUpdate}>
        <EmployeeForm
          key={employee.updatedAt}
          employee={employee}
          mode={mode}
          readOnly={!canUpdate}
          canAddCategory={canAddCategory}
          defaults={employeeFormDefaults(employee)}
          saving={update.isPending}
          onSetPassword={
            canUpdate
              ? () => {
                  setOutcome(null);
                  resend.reset();
                  setSettingPassword(true);
                }
              : undefined
          }
          invite={
            canUpdate
              ? {
                  onResend: () => {
                    setOutcome(null);
                    resend.mutate();
                  },
                  resending: resend.isPending,
                  onShare:
                    invitePath == null || contact == null
                      ? undefined
                      : () => {
                          setSharing(true);
                        },
                }
              : undefined
          }
          signInNotice={notice}
          onSave={async (values) => {
            await update.mutateAsync(
              updateEmployeePayload(values, {
                ...mode,
                expectedUpdatedAt: employee.updatedAt,
              }),
            );
            return EMPLOYEES_PATH;
          }}
        />
      </RoleFieldset>
      {invitePath != null && contact != null && (
        <ShareInviteDialog
          open={sharing}
          onOpenChange={setSharing}
          memberName={employee.name}
          companyName={company?.name ?? "our Company"}
          contact={contact}
          invitePath={invitePath}
        />
      )}
      {canUpdate &&
        !employee.isOwner &&
        employee.signIn?.canSetPassword === true && (
          <SetPasswordDialog
            employee={employee}
            open={settingPassword}
            onOpenChange={setSettingPassword}
            onDone={(next) => {
              setSettingPassword(false);
              setOutcome(next);
            }}
          />
        )}
    </div>
  );
}
