"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useId, type Ref } from "react";
import { MapPinIcon } from "@phosphor-icons/react/ssr";
import { buttonVariants } from "@repo/ui/components/button";
import { EmptyState } from "@repo/ui/components/empty-state";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";

import { pageHref } from "@/lib/page-href";
import {
  locationNames,
  locationOptionsQuery,
  type LocationOptions,
} from "@/src/queries/location-options";
import {
  locationLabel,
  type LocationRef,
} from "@/src/shared-kernel/location-ref";

export type LocationPickerProps = {
  projectId: string;
  /** A complete LocationRef, or null while nothing is chosen. */
  value: LocationRef | null;
  onChange: (value: LocationRef | null) => void;
  /** The select's id, for an outside label or a form's focus. */
  id?: string;
  /** The select, for react-hook-form's `field.ref`. */
  ref?: Ref<HTMLButtonElement>;
  /** The group's name; "Location" unless the form calls it something else. */
  label?: string;
  required?: boolean;
  disabled?: boolean;
  /** Marks the select invalid (a form error is shown by the form). */
  invalid?: boolean;
};

/**
 * Where on a Project a site entry happened (ADR CM-0013 §7, CM-0061 §4):
 * one of the Project's Locations. `onChange` gets a complete LocationRef.
 * Reads `…/location-options` with suspense.
 */
export function LocationPicker({ projectId, ...props }: LocationPickerProps) {
  const { data } = useSuspenseQuery(locationOptionsQuery(projectId));
  return <LocationField projectId={projectId} options={data} {...props} />;
}

/** One line for a LocationRef on this Project ("Location · Culvert C3"). */
export function LocationLabel({
  projectId,
  value,
  className,
}: {
  projectId: string;
  value: LocationRef;
  className?: string;
}) {
  const { data } = useSuspenseQuery(locationOptionsQuery(projectId));
  const names = locationNames(data, value);
  return (
    <span className={className}>
      {names == null ? "Location not available" : locationLabel(names)}
    </span>
  );
}

function LocationField({
  projectId,
  options,
  value,
  onChange,
  id,
  ref,
  label = "Location",
  required = false,
  disabled = false,
  invalid = false,
}: LocationPickerProps & { options: LocationOptions }) {
  const baseId = useId();
  const selectId = id ?? `${baseId}-location`;
  const rows = options.locations;
  const current = value?.locationId ?? null;

  if (rows.length === 0 && current == null)
    return <EmptyLocations projectId={projectId} label={label} />;

  // A stored id the Project no longer offers stays chosen until changed.
  const items =
    current == null || rows.some((row) => row.id === current)
      ? rows
      : [...rows, { id: current, name: "No longer available" }];
  return (
    <div role="group" aria-label={label} className="min-w-0 space-y-1.5">
      <Label htmlFor={selectId} required={required}>
        Location
      </Label>
      <Select
        items={items.map((row) => ({ value: row.id, label: row.name }))}
        value={current}
        disabled={disabled}
        onValueChange={(next) => {
          if (next == null) return;
          onChange({ type: "location", locationId: next });
        }}
      >
        <SelectTrigger
          id={selectId}
          ref={ref}
          className="w-full min-w-0"
          aria-invalid={invalid}
          aria-required={required}
        >
          <SelectValue placeholder="Choose a Location" />
        </SelectTrigger>
        <SelectContent
          align="start"
          alignItemWithTrigger={false}
          aria-label="Location"
        >
          {items.map((row) => (
            <SelectItem key={row.id} value={row.id}>
              {row.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function EmptyLocations({
  projectId,
  label,
}: {
  projectId: string;
  label: string;
}) {
  return (
    <EmptyState
      icon={MapPinIcon}
      tone="teal"
      size="sm"
      className="bg-card border p-6"
      aria-label={label}
      title="Nothing to locate this at yet"
      description="This Project has no Locations yet. Add a Location first."
      actions={
        <Link
          href={pageHref("/app/projects/[id]/locations", { id: projectId })}
          className={buttonVariants({ variant: "outline" })}
        >
          Open Locations
        </Link>
      }
    />
  );
}
