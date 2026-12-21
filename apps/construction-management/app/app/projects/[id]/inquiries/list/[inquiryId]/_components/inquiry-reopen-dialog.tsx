"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Button } from "@repo/ui/components/button";

import { FormAlert } from "@/components/auth/form-alert";
import { QueryHttpError } from "@/src/queries/http";
import {
  useReopenInquiry,
  type InquiryDetail,
} from "@/src/queries/sales-inquiries";

/**
 * **Reopen** a Converted or Lost inquiry: it goes back to Open at the
 * stage it had.
 */
export function InquiryReopenDialog({
  inquiry,
  open,
  onOpenChange,
}: {
  inquiry: InquiryDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const reopen = useReopenInquiry(inquiry.id);
  const failure = reopen.error;
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reopen.reset();
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{`Reopen ${inquiry.name}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            {`It goes back to Open${inquiry.funnelStage?.name == null ? "" : ` at ${inquiry.funnelStage.name}`}.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {failure != null ? (
          <FormAlert
            message={
              failure instanceof QueryHttpError
                ? failure.message
                : "Something went wrong. Please try again."
            }
          />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Keep closed</AlertDialogCancel>
          <Button
            type="button"
            disabled={reopen.isPending}
            onClick={() => {
              reopen.mutate(inquiry.updatedAt, {
                onSuccess: () => {
                  reopen.reset();
                  onOpenChange(false);
                },
              });
            }}
          >
            Reopen
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
