"use client";

import { useCompanyUser } from "@repo/auth/construction/react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { ChartNoAxesColumn, UserX } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@repo/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@repo/ui/components/item";
import { Label } from "@repo/ui/components/label";
import { Switch } from "@repo/ui/components/switch";

import { DeleteAccountDialog } from "@/app/app/profile/_components/account/delete-account-dialog";
import { DownloadMyDataAction } from "@/app/app/profile/_components/backups/download-my-data";
import { accountQueries, setShareUsageData } from "@/src/queries/account";

const USAGE_DATA_ID = "share-usage-data";

export function PrivacyAction({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action: ReactNode;
}) {
  return (
    <Item variant="outline" role="listitem" className="flex-wrap">
      <ItemMedia variant="icon">{icon}</ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>{title}</ItemTitle>
        <ItemDescription>{description}</ItemDescription>
      </ItemContent>
      <ItemActions>{action}</ItemActions>
    </Item>
  );
}

function DeleteAccountAction() {
  const { data } = useSuspenseQuery(accountQueries.account());
  const [open, setOpen] = useState(false);
  return (
    <>
      <PrivacyAction
        icon={<UserX />}
        title="Delete my account"
        description="Leave every Company and erase your sign-in. Your Team Member records stay with each Company, marked Left."
        action={
          <Button
            type="button"
            variant="destructive"
            onClick={() => {
              setOpen(true);
            }}
          >
            Delete account…
          </Button>
        }
      />
      {open && (
        <DeleteAccountDialog
          ownedCompanies={data.ownedCompanies}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}

/** On until the User turns it off, in every Company and on every device. */
function ShareUsageData() {
  const router = useRouter();
  const { user } = useCompanyUser();
  const [refreshing, startRefresh] = useTransition();
  const save = useMutation({
    mutationFn: setShareUsageData,
    // The Session in the root layout holds the choice, and page views follow it.
    onSuccess: () => {
      startRefresh(() => {
        router.refresh();
      });
    },
  });
  if (user == null) return null;
  // What they chose until the refreshed Session is here; then the Session, as
  // they may have chosen differently on another device.
  const chosen =
    !save.isError && (save.isPending || refreshing)
      ? save.variables
      : undefined;
  const shares = chosen?.share ?? user.shareUsageData;
  return (
    <Item variant="outline" role="listitem" className="flex-wrap">
      <ItemMedia variant="icon">
        <ChartNoAxesColumn />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>
          <Label htmlFor={USAGE_DATA_ID} className="leading-snug">
            Share usage data
          </Label>
        </ItemTitle>
        <ItemDescription
          id={`${USAGE_DATA_ID}-hint`}
          className="line-clamp-none"
        >
          Shows us which parts of the app are used, so we can improve them. The
          pages you open and actions such as creating a Project go to PostHog,
          our analytics provider, with an id for you and your Company. Names,
          contact details, amounts, photos, locations and what you type are
          never sent.
        </ItemDescription>
        {save.isError ? (
          <p role="alert" className="text-destructive text-sm">
            Couldn’t save your choice. Please try again.
          </p>
        ) : null}
      </ItemContent>
      <ItemActions>
        <Switch
          id={USAGE_DATA_ID}
          aria-describedby={`${USAGE_DATA_ID}-hint`}
          checked={shares}
          disabled={save.isPending}
          onCheckedChange={(share) => {
            save.mutate({ share });
          }}
        />
      </ItemActions>
    </Item>
  );
}

/**
 * Actions on the User's own data: Share usage data, Download My Data and Delete
 * My Account.
 */
export function PrivacySection() {
  return (
    <section aria-labelledby="privacy-heading" className="min-w-0 space-y-4">
      <div className="space-y-1">
        <h2 id="privacy-heading" className="text-lg font-semibold">
          Privacy
        </h2>
        <p className="text-muted-foreground text-sm">
          Your own data and your account.
        </p>
      </div>
      <ItemGroup className="gap-2">
        <ShareUsageData />
        <DownloadMyDataAction />
        <DeleteAccountAction />
      </ItemGroup>
    </section>
  );
}
