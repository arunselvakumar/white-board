"use client";

import {
  Check,
  Copy,
  MapPin,
  MoreHorizontal,
  Navigation,
  Pencil,
} from "lucide-react";
import { useState } from "react";
import { reportClientError } from "@repo/logging/browser";
import { Button, buttonVariants } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import { cn } from "@repo/ui/lib/utils";

import { coordinatesText } from "@/app/app/_components/map/coordinates";
import type { ProjectLocation } from "@/src/queries/project-structure";
import { gstStateName } from "@/src/shared-kernel/gst-states";

type Place = NonNullable<ProjectLocation["place"]>;

/** Opens the phone's map app, or Google Maps in a browser. */
function directionsUrl(place: Place): string {
  const destination = `${String(place.latitude)},${String(place.longitude)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination)}`;
}

function PlaceDetails({ name, place }: { name: string; place: Place }) {
  const [copiedGps, setCopiedGps] = useState<string | null>(null);
  const gps = coordinatesText(place);
  const copied = copiedGps === gps;
  return (
    <div className="mt-4 flex flex-wrap gap-x-8 gap-y-5 pb-1 sm:pl-[46px]">
      <div className="min-w-0 flex-[3_1_16rem]">
        <p className="text-muted-foreground mb-1.5 text-[13px]">Address</p>
        <address className="text-lg leading-snug break-words whitespace-pre-line not-italic sm:text-xl sm:leading-snug">
          {place.address}
          {"\n"}
          {place.city}, {gstStateName(place.stateCode) ?? place.stateCode}{" "}
          {place.pincode}
        </address>
      </div>
      <div className="flex-[2_1_15rem]">
        <p className="text-muted-foreground mb-1.5 text-[13px]">GPS</p>
        <div className="flex items-center gap-1">
          <span className="font-medium tabular-nums">{gps}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="-my-1.5"
            aria-label={copied ? "GPS copied" : `Copy the GPS of ${name}`}
            onClick={() => {
              navigator.clipboard.writeText(gps).then(
                () => {
                  setCopiedGps(gps);
                },
                // Refused by the browser; the text is there to select.
                (error: unknown) => {
                  setCopiedGps(null);
                  reportClientError(error, {
                    kind: "handled",
                    source: "copy-gps",
                  });
                },
              );
            }}
          >
            {copied ? <Check /> : <Copy />}
          </Button>
        </div>
        <a
          href={directionsUrl(place)}
          target="_blank"
          rel="noreferrer"
          className={cn(buttonVariants({ variant: "link" }), "mt-1 px-0")}
        >
          <Navigation aria-hidden="true" />
          Get directions
        </a>
      </div>
    </div>
  );
}

/** One Location under the map: its address in a line, or in full when open. */
export function LocationRow({
  location,
  number,
  open,
  onToggle,
  onEdit,
  onMoveUp,
  onMoveDown,
  onRemove,
}: {
  location: ProjectLocation;
  /** Its place in the list, as on its pin. */
  number: number;
  open: boolean;
  onToggle: () => void;
  /** Each left out when the Team Member may not. */
  onEdit?: () => void;
  onMoveUp?: { disabled: boolean; run: () => void };
  onMoveDown?: { disabled: boolean; run: () => void };
  onRemove?: () => void;
}) {
  const { name, description, place } = location;
  // An untagged Location never opens, so its description is always there.
  const details = open || place == null ? description : null;
  const heading = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold tabular-nums",
          open
            ? "bg-primary text-primary-foreground"
            : place == null
              ? "bg-muted text-muted-foreground"
              : "bg-[#2b2e45] text-white",
        )}
      >
        {number}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{name}</span>
        {open ? null : (
          <span className="text-muted-foreground line-clamp-2 text-sm break-words">
            {place == null
              ? "No pin yet"
              : `${place.address.replace(/\s*\n\s*/g, ", ")}, ${place.city}`}
          </span>
        )}
        {details == null ? null : (
          <span className="text-muted-foreground block text-sm break-words">
            {details}
          </span>
        )}
      </span>
    </>
  );
  const headingClass = "flex min-w-0 flex-1 items-center gap-3.5 text-left";
  return (
    <li className="px-4 py-4 sm:px-5">
      <div className="flex items-center gap-1 sm:gap-2">
        {place == null ? (
          <div className={headingClass}>{heading}</div>
        ) : (
          <Button
            type="button"
            variant="ghost"
            aria-expanded={open}
            className={cn(
              headingClass,
              "h-auto justify-start p-0 text-base font-normal whitespace-normal hover:bg-transparent aria-expanded:bg-transparent dark:hover:bg-transparent",
            )}
            onClick={onToggle}
          >
            {heading}
          </Button>
        )}
        {onEdit == null ? null : place == null ? (
          <Button
            type="button"
            variant="outline"
            aria-label={`Add a pin for ${name}`}
            onClick={onEdit}
          >
            <MapPin aria-hidden="true" />
            Add pin
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="max-sm:size-10 max-sm:px-0"
            aria-label={`Edit ${name}`}
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" />
            <span className="max-sm:hidden">Edit</span>
          </Button>
        )}
        {onMoveUp == null && onRemove == null ? null : (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Actions for ${name}`}
                />
              }
            >
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              {onMoveUp == null || onMoveDown == null ? null : (
                <>
                  <DropdownMenuItem
                    disabled={onMoveUp.disabled}
                    onClick={onMoveUp.run}
                  >
                    Move up
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={onMoveDown.disabled}
                    onClick={onMoveDown.run}
                  >
                    Move down
                  </DropdownMenuItem>
                </>
              )}
              {onRemove == null ? null : (
                <>
                  {onMoveUp == null ? null : <DropdownMenuSeparator />}
                  <DropdownMenuItem variant="destructive" onClick={onRemove}>
                    Remove
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {open && place != null ? (
        <PlaceDetails name={name} place={place} />
      ) : null}
    </li>
  );
}
