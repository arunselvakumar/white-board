"use client";

import { useActiveCompany } from "@repo/auth/construction/react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  useMutation,
  useQueryClient,
  useSuspenseQueries,
} from "@tanstack/react-query";
import {
  CalendarCheck,
  KeyRound,
  Send,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@repo/ui/components/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@repo/ui/components/tabs";

import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import { PersonAttendance } from "@/app/app/_components/person-attendance/person-attendance";
import {
  STAFF_SALARY,
  wageDefaults,
} from "@/app/app/staff/_components/wage-schema";
import { FormAlert } from "@/components/auth/form-alert";
import { RoleFieldset, ViewOnlyNote } from "@/components/view-only";
import { fieldForCode } from "@/lib/server-errors";
import { STAFF_PATH } from "@/lib/staff-nav";
import { teamMemberAttendanceQuery } from "@/src/queries/person-attendance";
import { ROLES_KEY, rolesQuery } from "@/src/queries/roles";
import {
  TEAM_MEMBERS_KEY,
  resendTeamMemberInvite,
  setTeamMemberRole,
  teamMemberQuery,
  updateTeamMember,
  type PasswordOutcome,
  type TeamMember,
} from "@/src/queries/team-members";

import { MemberStatusBadge } from "@/app/app/staff/office-staff/_components/member-status-badge";
import { RoleField } from "@/app/app/staff/office-staff/_components/role-field";
import { SetPasswordDialog } from "./set-password-dialog";
import { ShareInviteDialog } from "@/app/app/staff/office-staff/_components/share-invite-dialog";
import { signInWays } from "@/app/app/staff/office-staff/_components/sign-in-options";
import {
  TeamMemberDetailsFields,
  detailErrorFields,
  detailsInput,
  savedSalary,
  teamMemberDetailsSchema,
  type TeamMemberDetailsValues,
} from "@/app/app/staff/office-staff/_components/team-member-details-fields";

function valuesOf(member: TeamMember): TeamMemberDetailsValues {
  return {
    memberType: member.memberType,
    name: member.name,
    mobile: member.mobile?.replace(/^\+91/, "") ?? "",
    email: member.email ?? "",
    address: member.address ?? "",
    aadhaar: "",
    pan: "",
    emergencyContact: member.emergencyContact ?? "",
    salary: wageDefaults(savedSalary(member), STAFF_SALARY),
  };
}

const TABS = ["details", "attendance", "role"] as const;
type Tab = (typeof TABS)[number];

/** What the last sign-in action did, for the line under the header. */
type Notice = { tone: "status" | "alert"; text: string };

function passwordNotice(outcome: TeamMember & PasswordOutcome): Notice {
  if (outcome.passwordIgnored === "existing_account")
    return {
      tone: "alert",
      text: `${outcome.name} already has an account, so we did not set the password. They got a Join Request instead.`,
    };
  return {
    tone: "status",
    text: `Password set. ${outcome.name} signs in with ${signInWays(outcome)} and that password, and must change it the next time they sign in.`,
  };
}

/**
 * Edit Staff (ADR CM-0030): Details (the Details, Salary and
 * Sign-in cards, in Add Staff's order, ADR CM-0033 §1), Attendance (ADR
 * CM-0051) and Role tabs (Projects are set from the Project's
 * Resources), the tab kept in the address
 * (`?tab=attendance`), and from the header Set a new password and the
 * invitation. Without `canUpdate` it can only be read.
 */
export function EditTeamMember({
  id,
  canUpdate,
  canInvite: mayInvite,
  canAddRole,
  canSeeSalary,
  canSeeAttendance,
}: {
  id: string;
  /** Update on Staff: their details, Role and password. */
  canUpdate: boolean;
  /** Create on Staff: sending the invitation again. */
  canInvite: boolean;
  /** Role Management Create. */
  canAddRole: boolean;
  /** Financial on Staff (ADR CM-0032). */
  canSeeSalary: boolean;
  /** HRMS Attendance Read (ADR CM-0051 §5): without it the tab says so. */
  canSeeAttendance: boolean;
}) {
  const [{ data: member }, { data: roles }] = useSuspenseQueries({
    queries: [teamMemberQuery(id), rolesQuery],
  });
  const { company } = useActiveCompany();
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("details"),
  );
  const queryClient = useQueryClient();
  const saved = async (updated: TeamMember) => {
    queryClient.setQueryData(teamMemberQuery(id).queryKey, updated);
    await queryClient.invalidateQueries({ queryKey: TEAM_MEMBERS_KEY });
  };

  const form = useForm<TeamMemberDetailsValues>({
    resolver: zodResolver(teamMemberDetailsSchema(canSeeSalary)),
    defaultValues: valuesOf(member),
  });
  const details = useMutation({
    mutationFn: (values: TeamMemberDetailsValues) =>
      updateTeamMember(
        id,
        detailsInput(values, { keepIdentifiersWhenBlank: true, canSeeSalary }),
      ),
    onSuccess: async (updated) => {
      await saved(updated);
      form.reset(valuesOf(updated));
    },
  });

  const [roleId, setRoleId] = useState<string | null>(member.role?.id ?? null);
  const role = useMutation({
    mutationFn: (next: string) => setTeamMemberRole(id, next),
    onSuccess: async (updated) => {
      await saved(updated);
      // Both Roles' staff counts changed.
      await queryClient.invalidateQueries({ queryKey: ROLES_KEY });
    },
  });

  const [notice, setNotice] = useState<Notice | null>(null);
  const [settingPassword, setSettingPassword] = useState(false);
  const [sharing, setSharing] = useState(false);
  const invite = useMutation({
    mutationFn: () => resendTeamMemberInvite(id),
    onSuccess: async (updated) => {
      await saved(updated);
      setNotice(null);
      setSharing(true);
    },
  });

  const canInvite =
    mayInvite &&
    !member.isOwner &&
    member.status !== "active" &&
    member.email != null;
  const canSetPassword = canUpdate && member.canSetPassword;
  const roleChanged = roleId != null && roleId !== member.role?.id;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          back={{ label: "Office Staff", href: STAFF_PATH }}
          title={member.name}
          watermark="Office Staff"
          meta={
            <span className="inline-flex flex-wrap items-center gap-2">
              {member.role == null ? null : `Role: ${member.role.name}`}
              <MemberStatusBadge status={member.status} />
            </span>
          }
          actions={
            canSetPassword || canInvite ? (
              <>
                {canInvite && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={invite.isPending}
                    onClick={() => {
                      invite.mutate();
                    }}
                  >
                    <Send aria-hidden="true" />
                    {member.status === "rejected"
                      ? "Invite again"
                      : "Send invitation"}
                  </Button>
                )}
                {canSetPassword && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setNotice(null);
                      setSettingPassword(true);
                    }}
                  >
                    <KeyRound aria-hidden="true" />
                    Set a new password
                  </Button>
                )}
              </>
            ) : null
          }
        />
        {notice != null &&
          (notice.tone === "alert" ? (
            <p
              role="alert"
              className="bg-card rounded-lg border px-4 py-3 text-sm"
            >
              {notice.text}
            </p>
          ) : (
            <p
              role="status"
              className="bg-card text-muted-foreground rounded-lg border px-4 py-3 text-sm"
            >
              {notice.text}
            </p>
          ))}
        <FormAlert
          message={
            invite.error == null
              ? undefined
              : fieldForCode(invite.error, {}).message
          }
        />
        <Tabs
          value={tab}
          onValueChange={(next: Tab) => {
            void setTab(next === "details" ? null : next);
          }}
          className="gap-6"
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
            <TabsTrigger value="role">
              <ShieldCheck aria-hidden="true" />
              Role
            </TabsTrigger>
          </TabsList>

          <TabsContent value="details">
            <RoleFieldset canUpdate={canUpdate}>
              <form
                noValidate
                className="space-y-6"
                onSubmit={(event) => {
                  void form.handleSubmit(async (values) => {
                    try {
                      await details.mutateAsync(values);
                    } catch (error) {
                      const { field, message } = fieldForCode(
                        error,
                        detailErrorFields(values),
                      );
                      if (field == null) form.setError("root", { message });
                      else
                        form.setError(
                          field,
                          { message },
                          { shouldFocus: true },
                        );
                    }
                  })(event);
                }}
              >
                <TeamMemberDetailsFields
                  form={form}
                  masked={{
                    aadhaar: member.aadhaarMasked,
                    pan: member.panMasked,
                  }}
                  mobileLocked={member.mobileLocked}
                  canSeeSalary={canSeeSalary}
                  readOnly={!canUpdate}
                />
                <FormAlert message={form.formState.errors.root?.message} />
                {details.isSuccess && !form.formState.isDirty && (
                  <p role="status" className="text-muted-foreground text-sm">
                    Saved.
                  </p>
                )}
                {canUpdate ? (
                  <div className="flex justify-end">
                    <Button type="submit" disabled={details.isPending}>
                      {details.isPending ? "Saving…" : "Save details"}
                    </Button>
                  </div>
                ) : (
                  <ViewOnlyNote />
                )}
              </form>
            </RoleFieldset>
          </TabsContent>

          <TabsContent value="attendance">
            {canSeeAttendance ? (
              <PersonAttendance
                query={teamMemberAttendanceQuery(id)}
                emptyMessage="Check-ins and back-dated days from HRMS Attendance will show here."
              />
            ) : (
              <p className="text-muted-foreground text-sm">
                Attendance comes from HRMS Attendance. You need HRMS Attendance
                Read to see it; ask the Owner to change your Permission Matrix.
              </p>
            )}
          </TabsContent>

          <TabsContent value="role" className="space-y-4">
            {member.isOwner ? (
              <p className="text-muted-foreground text-sm">
                The Owner can do everything, so they have no Role.
              </p>
            ) : (
              <>
                <RoleField
                  id="member-role"
                  roles={roles}
                  value={roleId}
                  disabled={!canUpdate}
                  canAddRole={canAddRole}
                  onChange={(next) => {
                    setRoleId(next);
                    role.reset();
                  }}
                />
                <FormAlert
                  message={
                    role.error == null
                      ? undefined
                      : fieldForCode(role.error, {}).message
                  }
                />
                {role.isSuccess && (
                  <p role="status" className="text-muted-foreground text-sm">
                    Role saved. It applies from their next request.
                  </p>
                )}
                {canUpdate ? (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      disabled={!roleChanged || role.isPending}
                      onClick={() => {
                        if (roleId != null) role.mutate(roleId);
                      }}
                    >
                      {role.isPending ? "Saving…" : "Save Role"}
                    </Button>
                  </div>
                ) : (
                  <ViewOnlyNote />
                )}
              </>
            )}
          </TabsContent>
        </Tabs>
      </div>
      {canSetPassword && (
        <SetPasswordDialog
          member={member}
          open={settingPassword}
          onOpenChange={setSettingPassword}
          onDone={(outcome) => {
            setSettingPassword(false);
            setNotice(passwordNotice(outcome));
          }}
        />
      )}
      {member.invitePath != null && member.email != null && (
        <ShareInviteDialog
          open={sharing}
          onOpenChange={setSharing}
          memberName={member.name}
          companyName={company?.name ?? "our Company"}
          email={member.email}
          invitePath={member.invitePath}
        />
      )}
    </div>
  );
}
