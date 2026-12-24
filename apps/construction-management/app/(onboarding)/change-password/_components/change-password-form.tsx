"use client";

import {
  navigateInApp,
  useCompanyChangePassword,
} from "@repo/auth/construction/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Button } from "@repo/ui/components/button";

import { authErrorMessage } from "@/lib/auth-errors";
import { continuePath } from "@/lib/safe-redirect";

import { AuthHeading } from "@/components/auth/auth-heading";
import {
  ChangePasswordFields,
  changePasswordSchema,
  EMPTY_CHANGE_PASSWORD,
  type ChangePasswordValues,
} from "@/components/auth/change-password-fields";
import { FormAlert } from "@/components/auth/form-alert";

/**
 * The first sign-in after an admin set the password (ADR CM-0030 §8): the
 * Temporary Password, then one of their own. Other devices are signed out;
 * then on to the app.
 */
export function ChangePasswordForm({
  redirectUrl,
}: {
  redirectUrl: string | null;
}) {
  const change = useCompanyChangePassword();
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY_CHANGE_PASSWORD,
  });
  const busy = form.formState.isSubmitting || change.fetchStatus === "fetching";

  const onSubmit = async (values: ChangePasswordValues) => {
    const { error } = await change.changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
    });
    if (error == null) navigateInApp(continuePath(redirectUrl));
  };

  return (
    <>
      <AuthHeading
        title="Choose your own password"
        description="Your Company admin set the password you signed in with. Replace it with one only you know."
      />
      <form
        method="post"
        onSubmit={(event) => {
          void form.handleSubmit(onSubmit)(event);
        }}
        className="space-y-4"
        noValidate
      >
        <ChangePasswordFields
          form={form}
          error={change.error}
          currentPlaceholder="The one you were given"
        />
        <FormAlert message={authErrorMessage(change.error, "global")} />
        <Button type="submit" disabled={busy} className="h-10 w-full">
          {busy ? "Saving…" : "Save and continue"}
        </Button>
      </form>
    </>
  );
}
