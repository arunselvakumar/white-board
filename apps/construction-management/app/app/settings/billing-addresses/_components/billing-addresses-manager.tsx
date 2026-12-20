"use client";

import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { MapPinIcon } from "@phosphor-icons/react/ssr";
import { MoreHorizontal, Plus } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@repo/ui/components/alert-dialog";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { EmptyState } from "@repo/ui/components/empty-state";

import { FormAlert } from "@/components/auth/form-alert";
import { PageHeader } from "@/app/app/_components/app-shell/page-header";
import type { RecordActions } from "@/lib/record-actions";
import { QueryHttpError } from "@/src/queries/http";
import {
  billingAddressesQuery,
  deleteBillingAddress,
  makeDefaultBillingAddress,
  type BillingAddressItem,
} from "@/src/queries/billing-addresses";

import { BillingAddressDialog } from "./billing-address-dialog";

function messageOf(cause: unknown): string {
  return cause instanceof QueryHttpError
    ? cause.message
    : "Something went wrong. Please try again.";
}

/** The addresses Purchase Orders bill from, changed as the Role allows. */
export function BillingAddressesManager({
  actions,
}: {
  actions: RecordActions;
}) {
  const { data } = useSuspenseQuery(billingAddressesQuery);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<BillingAddressItem | "new" | null>(
    null,
  );
  const [deleting, setDeleting] = useState<BillingAddressItem | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: billingAddressesQuery.queryKey });
  const remove = useMutation({ mutationFn: deleteBillingAddress });
  const promote = useMutation({ mutationFn: makeDefaultBillingAddress });
  const others = data.items.length - 1;

  const addButton = actions.create ? (
    <Button
      type="button"
      onClick={() => {
        setError(undefined);
        setEditing("new");
      }}
    >
      <Plus aria-hidden="true" />
      Add billing address
    </Button>
  ) : undefined;

  return (
    <div className="w-full p-6">
      <div className="w-full max-w-4xl space-y-6">
        <PageHeader
          back={{ label: "Settings", href: "/app/settings" }}
          title="Billing addresses"
          meta="The addresses and GSTINs your Purchase Orders bill from. New orders start with the default."
          actions={data.items.length > 0 ? addButton : undefined}
        />

        <FormAlert message={error} />

        {data.items.length === 0 ? (
          <EmptyState
            icon={MapPinIcon}
            tone="teal"
            title="No billing addresses yet"
            description={
              actions.create
                ? "Add the address and GSTIN you bill from. The first one you add becomes the default on Purchase Orders."
                : undefined
            }
            className="bg-card border"
            actions={addButton}
          />
        ) : (
          <ul
            aria-label="Billing addresses"
            className="bg-card divide-y rounded-xl border"
          >
            {data.items.map((item) => (
              <li
                key={item.id}
                aria-label={item.name}
                className="flex items-start justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    <span className="break-words">{item.name}</span>
                    {item.isDefault && <Badge>Default</Badge>}
                  </p>
                  <p className="text-sm break-words whitespace-pre-line">
                    {item.address}
                  </p>
                  <p className="text-muted-foreground text-sm break-words">
                    {item.stateName} ({item.stateCode})
                    {item.gstin == null ? (
                      " · No GSTIN"
                    ) : (
                      <>
                        {" · GSTIN "}
                        <span className="font-mono">{item.gstin}</span>
                      </>
                    )}
                  </p>
                </div>
                {actions.update || actions.delete ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Actions for ${item.name}`}
                        />
                      }
                    >
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-40">
                      {actions.update && (
                        <DropdownMenuItem
                          onClick={() => {
                            setError(undefined);
                            setEditing(item);
                          }}
                        >
                          Edit
                        </DropdownMenuItem>
                      )}
                      {actions.update && !item.isDefault && (
                        <DropdownMenuItem
                          onClick={() => {
                            setError(undefined);
                            promote.mutate(item.id, {
                              onSuccess: () => void refresh(),
                              onError: (cause) => {
                                setError(messageOf(cause));
                                void refresh();
                              },
                            });
                          }}
                        >
                          Make default
                        </DropdownMenuItem>
                      )}
                      {actions.update && actions.delete && (
                        <DropdownMenuSeparator />
                      )}
                      {actions.delete && (
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => {
                            setError(undefined);
                            setDeleting(item);
                          }}
                        >
                          Delete
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {editing != null && (
          <BillingAddressDialog
            address={editing === "new" ? null : editing}
            onClose={() => {
              setEditing(null);
            }}
            onSaved={() => {
              setEditing(null);
              void refresh();
            }}
          />
        )}

        <AlertDialog
          open={deleting != null}
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                Purchase Orders already saved keep this address.
                {deleting?.isDefault === true && others > 0
                  ? " The oldest remaining address becomes the default."
                  : ""}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => {
                  const target = deleting;
                  setDeleting(null);
                  if (target == null) return;
                  remove.mutate(target.id, {
                    onSuccess: () => void refresh(),
                    onError: (cause) => {
                      setError(messageOf(cause));
                      void refresh();
                    },
                  });
                }}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
