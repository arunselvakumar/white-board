"use client";

import { useCompanyChangePassword } from "@repo/auth/construction/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";

import {
  ChangePasswordFields,
  changePasswordSchema,
  EMPTY_CHANGE_PASSWORD,
  type ChangePasswordValues,
} from "@/components/auth/change-password-fields";
import { FormAlert } from "@/components/auth/form-alert";
import { authErrorMessage } from "@/lib/auth-errors";
import { accountQueries, signOutOtherDevices } from "@/src/queries/account";

/**
 * Change Password from the account menu, for every User. This device stays
 * signed in, in the same Company; every other one is signed out. Below `md`
 * the sidebar is a sheet, so it opens nested over it.
 */
export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent forceOverlay>
        {/* Unmounts on close, so no password outlives the dialog. */}
        <ChangePasswordPanel />
      </DialogContent>
    </Dialog>
  );
}

function ChangePasswordPanel() {
  const queryClient = useQueryClient();
  const change = useCompanyChangePassword();
  const signOutOthers = useMutation({
    mutationFn: signOutOtherDevices,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: accountQueries.key.devices }),
  });
  const [changed, setChanged] = useState(false);
  const doneRef = useRef<HTMLButtonElement>(null);
  // The button that had focus is gone with the form.
  useEffect(() => {
    if (changed) doneRef.current?.focus();
  }, [changed]);
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY_CHANGE_PASSWORD,
  });
  const busy = form.formState.isSubmitting;

  const onSubmit = async (values: ChangePasswordValues) => {
    const { error } = await change.changePassword({
      currentPassword: values.currentPassword,
      newPassword: values.newPassword,
      replaceSessions: false,
    });
    if (error != null) {
      form.setFocus("currentPassword");
      return;
    }
    // The password is changed either way; the panel says when this failed.
    await signOutOthers.mutateAsync().catch(() => null);
    setChanged(true);
  };

  if (changed)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Password changed</DialogTitle>
          <DialogDescription role="status">
            {signOutOthers.isError
              ? "Sign in with the new password from now on. Your other devices could not be signed out: do that in My Profile, under Devices."
              : "Sign in with the new password from now on. Your other devices are signed out."}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose ref={doneRef} render={<Button type="button" />}>
            Done
          </DialogClose>
        </DialogFooter>
      </>
    );

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        void form.handleSubmit(onSubmit)(event);
      }}
    >
      <DialogHeader>
        <DialogTitle>Change Password</DialogTitle>
        <DialogDescription>
          You stay signed in here. Your other devices are signed out.
        </DialogDescription>
      </DialogHeader>
      <ChangePasswordFields form={form} error={change.error} />
      <FormAlert message={authErrorMessage(change.error, "global")} />
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>
          Cancel
        </DialogClose>
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Change password"}
        </Button>
      </DialogFooter>
    </form>
  );
}
