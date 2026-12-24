"use client";

import type { AuthError } from "@repo/auth/construction/react";
import type { UseFormReturn } from "react-hook-form";
import { z } from "zod";
import { Label } from "@repo/ui/components/label";

import { authErrorMessage } from "@/lib/auth-errors";

import { FieldError } from "./field-error";
import { PasswordField } from "./password-field";

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter the password you signed in with"),
    newPassword: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128, "Use at most 128 characters"),
    confirm: z.string().min(1, "Type the new password again"),
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    path: ["newPassword"],
    message: "Choose a password different from the current one",
  })
  .refine((values) => values.confirm === values.newPassword, {
    path: ["confirm"],
    message: "The two passwords do not match",
  });

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const EMPTY_CHANGE_PASSWORD: ChangePasswordValues = {
  currentPassword: "",
  newPassword: "",
  confirm: "",
};

/**
 * Current password, New password and Confirm new password, for the first
 * sign-in with a Temporary Password (ADR CM-0030 §8) and for Change Password
 * in the account menu. `error` is the server's answer; what belongs to no
 * field is left to the form.
 */
export function ChangePasswordFields({
  form,
  error,
  currentPlaceholder,
}: {
  form: UseFormReturn<ChangePasswordValues>;
  error: AuthError | null;
  currentPlaceholder?: string;
}) {
  const { errors } = form.formState;
  const currentError =
    errors.currentPassword?.message ??
    authErrorMessage(error, "currentPassword");
  const newError =
    errors.newPassword?.message ?? authErrorMessage(error, "password");
  const confirmError = errors.confirm?.message;
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="current-password" required>
          Current password
        </Label>
        <PasswordField
          id="current-password"
          autoComplete="current-password"
          placeholder={currentPlaceholder}
          aria-required
          aria-invalid={currentError != null}
          aria-describedby="current-password-error"
          {...form.register("currentPassword")}
        />
        <FieldError id="current-password-error" message={currentError} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="new-password" required>
          New password
        </Label>
        <PasswordField
          id="new-password"
          autoComplete="new-password"
          placeholder="At least 8 characters"
          aria-required
          aria-invalid={newError != null}
          aria-describedby="new-password-hint new-password-error"
          {...form.register("newPassword")}
        />
        <p id="new-password-hint" className="text-muted-foreground text-xs">
          At least 8 characters. You sign in with it from now on.
        </p>
        <FieldError id="new-password-error" message={newError} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="confirm-password" required>
          Confirm new password
        </Label>
        <PasswordField
          id="confirm-password"
          autoComplete="new-password"
          aria-required
          aria-invalid={confirmError != null}
          aria-describedby="confirm-password-error"
          {...form.register("confirm")}
        />
        <FieldError id="confirm-password-error" message={confirmError} />
      </div>
    </>
  );
}
