"use client";

import { KeyRound, Send, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import { Button } from "@repo/ui/components/button";
import { Label, RequiredIndicator } from "@repo/ui/components/label";
import { RadioGroup, RadioGroupItem } from "@repo/ui/components/radio-group";
import { Switch } from "@repo/ui/components/switch";

import { FieldError } from "@/components/auth/field-error";
import { PasswordField } from "@/components/auth/password-field";
import { FormSection } from "@/components/forms/form-section";
import type { EmployeeResponse } from "@/src/queries/employees";

import { MemberStatusBadge } from "@/app/app/staff/_components/member-status-badge";
import { signInWays } from "@/app/app/staff/_components/temporary-password";
import type { EmployeeFormValues } from "./employee-form-schema";
import { rolePhrase } from "./role-choices";

export type EmployeeSignIn = NonNullable<EmployeeResponse["signIn"]>;

function when(iso: string | null): string | null {
  if (iso == null) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

/** What their sign-in is today, in a sentence. */
function statusText(
  signIn: EmployeeSignIn,
  contact: { mobile: string | null; email: string | null },
): string {
  // An email someone else signs in with is not a way in for them.
  const ways = signInWays(
    signIn.emailInUse && contact.mobile != null
      ? { ...contact, email: null }
      : contact,
  );
  if (signIn.status === "active") {
    const joined = when(signIn.joinedAt);
    return `They sign in with ${ways} and their password${joined == null ? "" : `; joined on ${joined}`}.`;
  }
  if (signIn.status === "left")
    return "They left the Company and can no longer sign in.";
  if (signIn.status === "rejected")
    return "They declined the Join Request, so they cannot sign in here.";
  const invited = when(signIn.invitedAt);
  return `Invited${invited == null ? "" : ` on ${invited}`}. They show as Joining Pending until they sign in with ${ways} and accept.`;
}

/** One choice of a radio card: Set a password, Invite them, Normal, HRMS. */
function RadioCard({
  value,
  title,
  text,
}: {
  value: string;
  title: string;
  text: string;
}) {
  return (
    <Label className="bg-card has-data-checked:border-primary flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal">
      <RadioGroupItem value={value} aria-label={title} />
      <span className="space-y-0.5">
        <span className="block font-semibold">{title}</span>
        <span className="text-muted-foreground block text-xs">{text}</span>
      </span>
    </Label>
  );
}

/** Normal, or Human Resources only: which plan count they use (ADR CM-0062 §2). */
function MemberTypeField({
  form,
  disabled,
}: {
  form: UseFormReturn<EmployeeFormValues>;
  disabled: boolean;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">
        Member type
        <RequiredIndicator />
      </legend>
      <Controller
        name="memberType"
        control={form.control}
        render={({ field }) => (
          <RadioGroup
            value={field.value}
            // Base UI radios ignore a disabled fieldset.
            disabled={disabled}
            onValueChange={(value) => {
              field.onChange(value);
            }}
            className="grid gap-3 sm:grid-cols-2"
            aria-required
          >
            <RadioCard
              value="normal"
              title="Normal"
              text="Works on Projects. Their Role decides what they may do."
            />
            <RadioCard
              value="hrms"
              title="Human Resources only"
              text="Attendance, leave and salary. No Projects."
            />
          </RadioGroup>
        )}
      />
    </fieldset>
  );
}

/** Set a password or Invite them, for someone without a sign-in. */
function NewSignIn({
  form,
  companyName,
  disabled,
}: {
  form: UseFormReturn<EmployeeFormValues>;
  companyName: string;
  disabled: boolean;
}) {
  const [method, mobile, email, password] = useWatch({
    control: form.control,
    name: ["signInMethod", "mobile", "email", "password"],
  });
  const errors = form.formState.errors;
  const ways = signInWays({ mobile, email });
  return (
    <div className="bg-card space-y-4 rounded-lg border p-4">
      <Controller
        name="signInMethod"
        control={form.control}
        render={({ field }) => (
          <RadioGroup
            value={field.value}
            disabled={disabled}
            aria-label="How they start"
            onValueChange={(value) => {
              field.onChange(value);
              form.clearErrors(["password", "email"]);
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <RadioCard
              value="password"
              title="Set a password"
              text="They sign in straight away with their mobile or email and the password you give them."
            />
            <RadioCard
              value="invite"
              title="Invite them"
              text={`We send them a link to join ${companyName}. They choose their own password.`}
            />
          </RadioGroup>
        )}
      />
      {method === "password" ? (
        <div className="max-w-md space-y-1.5">
          <Label htmlFor="employee-password" required>
            Password
          </Label>
          <PasswordField
            id="employee-password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            aria-required="true"
            aria-describedby="employee-password-hint"
            aria-invalid={errors.password != null}
            {...form.register("password")}
          />
          <p
            id="employee-password-hint"
            className="text-muted-foreground text-xs"
          >
            {password === ""
              ? `Give it to them yourself. They sign in with ${ways} and must change it the first time.`
              : `They can sign in with ${ways} as soon as you save, and must change it the first time they sign in.`}
          </p>
          <FieldError message={errors.password?.message} />
        </div>
      ) : (
        <p className="text-muted-foreground text-sm">
          {email.trim() === ""
            ? "Enter their email under Basic: the invitation goes there."
            : `We email ${email.trim()} a link to join ${companyName}. They show as Joining Pending until they accept. You can also share the link yourself.`}
        </p>
      )}
    </div>
  );
}

/**
 * The Sign-in card on Add and Edit Employee (ADR CM-0055 §4, CM-0062 §2).
 * "Can sign in" is off by default. Turned on for someone without a
 * sign-in, the admin chooses Set a password or Invite them, and Normal or
 * Human Resources only; they sign in with their mobile or their email. For someone
 * who signs in already, Edit shows the status, Set password, and while
 * Joining Pending Share invite link and Resend invite; turning it off
 * removes the sign-in on Save. The Owner's sign-in cannot be turned off.
 */
export function EmployeeSignInCard({
  form,
  roleNames,
  signIn,
  contact,
  companyName,
  isOwner = false,
  onSetPassword,
  onResendInvite,
  resending = false,
  onShareInvite,
  notice,
  readOnly = false,
}: {
  form: UseFormReturn<EmployeeFormValues>;
  /** The Roles chosen on the form, which their sign-in uses. */
  roleNames: readonly string[];
  /** Their sign-in on Edit; null on Add and for one without. */
  signIn: EmployeeSignIn | null;
  /** The saved mobile and email, for the status line. */
  contact: { mobile: string | null; email: string | null };
  companyName: string;
  /** The Owner's Employee (ADR CM-0062 §4). */
  isOwner?: boolean;
  onSetPassword?: () => void;
  /** Resend invite, while Joining Pending. */
  onResendInvite?: () => void;
  resending?: boolean;
  /** Share invite link, while Joining Pending. */
  onShareInvite?: () => void;
  /** What Set password or Resend invite did, under the status. */
  notice?: ReactNode;
  /** The viewer's Role can read it but not change it. */
  readOnly?: boolean;
}) {
  const canSignIn = useWatch({ control: form.control, name: "canSignIn" });
  const roleLine =
    roleNames.length === 0
      ? "Signs in with the Role chosen above"
      : `Signs in with ${rolePhrase(roleNames)}`;
  const pending = signIn?.status === "joining_pending";
  const canSetPassword =
    signIn?.canSetPassword === true && !isOwner && onSetPassword != null;
  const canShare = pending && onShareInvite != null;
  const canResend = pending && onResendInvite != null;

  return (
    <FormSection
      title="Sign-in"
      hint="Optional. What they may do comes from the Permission Matrix of each Role they hold."
    >
      <Controller
        name="canSignIn"
        control={form.control}
        render={({ field }) => (
          <div className="bg-card flex items-start justify-between gap-4 rounded-lg border p-3">
            <div className="min-w-0 space-y-0.5">
              <Label htmlFor="employee-can-sign-in">Can sign in</Label>
              <p
                id="employee-can-sign-in-hint"
                className="text-muted-foreground text-xs"
              >
                {isOwner
                  ? "The Owner always signs in, and can do everything."
                  : field.value
                    ? signIn != null
                      ? roleLine
                      : `${roleLine}, with their mobile or email.`
                    : signIn != null
                      ? "Saving removes their sign-in. Their records stay."
                      : "Off: they are on attendance and wages but do not sign in."}
              </p>
            </div>
            <Switch
              id="employee-can-sign-in"
              aria-describedby="employee-can-sign-in-hint"
              checked={field.value}
              disabled={readOnly || isOwner}
              onCheckedChange={(on) => {
                field.onChange(on);
                if (!on) form.clearErrors(["password", "mobile", "email"]);
              }}
            />
          </div>
        )}
      />

      {canSignIn && signIn != null && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">Status</p>
            <MemberStatusBadge status={signIn.status} />
          </div>
          <p className="text-muted-foreground text-sm">
            {statusText(signIn, contact)}
          </p>
          {canSetPassword || canShare || canResend ? (
            <div className="flex flex-wrap gap-2">
              {canShare && (
                <Button type="button" variant="outline" onClick={onShareInvite}>
                  <Share2 aria-hidden="true" />
                  Share invite link
                </Button>
              )}
              {canResend && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={resending}
                  onClick={onResendInvite}
                >
                  <Send aria-hidden="true" />
                  {resending ? "Sending…" : "Resend invite"}
                </Button>
              )}
              {canSetPassword && (
                <Button type="button" variant="outline" onClick={onSetPassword}>
                  <KeyRound aria-hidden="true" />
                  Set password
                </Button>
              )}
            </div>
          ) : null}
          {notice}
        </div>
      )}

      {canSignIn && signIn == null && (
        <NewSignIn form={form} companyName={companyName} disabled={readOnly} />
      )}

      {canSignIn && !isOwner && (
        <MemberTypeField form={form} disabled={readOnly} />
      )}
    </FormSection>
  );
}

/** How an Employee signs in, in one badge: their status, or No sign-in. */
export function SignInBadge({ signIn }: { signIn: EmployeeSignIn | null }) {
  if (signIn == null) return null;
  return <MemberStatusBadge status={signIn.status} />;
}
