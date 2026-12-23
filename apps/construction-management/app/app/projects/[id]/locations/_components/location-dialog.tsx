"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LocateFixed, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState, type ClipboardEvent } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@repo/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@repo/ui/components/dialog";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
import { Textarea } from "@repo/ui/components/textarea";

import {
  LocationError,
  getDeviceLocation,
} from "@/app/app/_components/device-location";
import {
  coordinate,
  coordinatePair,
} from "@/app/app/_components/map/coordinates";
import { LocationMapSkeleton } from "@/app/app/projects/[id]/_components/structure/structure-skeletons";
import { FieldError } from "@/components/auth/field-error";
import { FormAlert } from "@/components/auth/form-alert";
import { fieldForCode } from "@/lib/server-errors";
import {
  LOCATION_ADDRESS_MAX,
  LOCATION_CITY_MAX,
  LOCATION_DESCRIPTION_MAX,
  LOCATION_NAME_MAX,
  PINCODE,
} from "@/src/projects/domain/location";
import {
  useLocationCommand,
  type ProjectLocation,
} from "@/src/queries/project-structure";
import { isLatitude, isLongitude } from "@/src/shared-kernel/geo";
import { GST_STATES } from "@/src/shared-kernel/gst-states";

import type { LocationPinMapProps } from "./location-pin-map";

const LocationPinMap = dynamic<LocationPinMapProps>(
  () => import("./location-pin-map"),
  {
    ssr: false,
    loading: () => <LocationMapSkeleton className="h-64 w-full rounded-none" />,
  },
);

const STATE_ITEMS = GST_STATES.map((state) => ({
  value: state.code,
  label: state.name,
}));

const NO_PIN =
  "Tag this Location on the map, or type its latitude and longitude";

function atMost(max: number): string {
  return `Use at most ${String(max)} characters`;
}

const schema = z
  .object({
    latitude: z.string().trim(),
    longitude: z.string().trim(),
    name: z
      .string()
      .trim()
      .min(1, "Enter the Location name")
      .max(LOCATION_NAME_MAX, atMost(LOCATION_NAME_MAX)),
    address: z
      .string()
      .trim()
      .min(1, "Enter the address")
      .max(LOCATION_ADDRESS_MAX, atMost(LOCATION_ADDRESS_MAX)),
    city: z
      .string()
      .trim()
      .min(1, "Enter the city or town")
      .max(LOCATION_CITY_MAX, atMost(LOCATION_CITY_MAX)),
    stateCode: z.string().min(1, "Choose the state"),
    pincode: z
      .string()
      .refine(
        (value) => PINCODE.test(value.replace(/\s+/g, "")),
        "Enter a 6-digit PIN code",
      ),
    description: z
      .string()
      .trim()
      .max(LOCATION_DESCRIPTION_MAX, atMost(LOCATION_DESCRIPTION_MAX)),
  })
  .superRefine((values, context) => {
    const latitude = coordinate(values.latitude);
    const longitude = coordinate(values.longitude);
    const untagged = values.latitude === "" && values.longitude === "";
    if (latitude == null || !isLatitude(latitude))
      context.addIssue({
        code: "custom",
        path: ["latitude"],
        message: untagged ? NO_PIN : "Enter a latitude from -90 to 90",
      });
    if (longitude == null || !isLongitude(longitude))
      context.addIssue({
        code: "custom",
        path: ["longitude"],
        message: untagged ? NO_PIN : "Enter a longitude from -180 to 180",
      });
  });

type Values = z.infer<typeof schema>;

const SERVER_FIELDS: Record<string, keyof Values> = {
  LOCATION_NAME_REQUIRED: "name",
  LOCATION_NAME_TOO_LONG: "name",
  LOCATION_NAME_IN_USE: "name",
  LOCATION_DESCRIPTION_TOO_LONG: "description",
  LOCATION_ADDRESS_REQUIRED: "address",
  LOCATION_ADDRESS_TOO_LONG: "address",
  LOCATION_CITY_REQUIRED: "city",
  LOCATION_CITY_TOO_LONG: "city",
  LOCATION_STATE_INVALID: "stateCode",
  LOCATION_PINCODE_INVALID: "pincode",
  LOCATION_LATITUDE_INVALID: "latitude",
  LOCATION_LONGITUDE_INVALID: "longitude",
};

type Place = NonNullable<ProjectLocation["place"]>;

/** Add a Location, or edit one with the `updatedAt` it loaded. */
export function LocationDialog({
  projectId,
  location,
  near,
  onSaved,
  onRemove,
  onClose,
}: {
  projectId: string;
  /** Null to add. */
  location: ProjectLocation | null;
  /** Another Location's place: opens the map there and offers its state. */
  near: Place | null;
  onSaved: (id: string) => void;
  /** Left out when the Team Member may not remove it. */
  onRemove?: () => void;
  onClose: () => void;
}) {
  const command = useLocationCommand(projectId);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<{
    error: boolean;
    text: string;
  } | null>(null);
  const place = location?.place ?? null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      latitude: place?.latitude.toFixed(6) ?? "",
      longitude: place?.longitude.toFixed(6) ?? "",
      name: location?.name ?? "",
      address: place?.address ?? "",
      city: place?.city ?? "",
      stateCode: place?.stateCode ?? near?.stateCode ?? "",
      pincode: place?.pincode ?? "",
      description: location?.description ?? "",
    },
  });
  const errors = form.formState.errors;
  const [latitudeText, longitudeText] = useWatch({
    control: form.control,
    name: ["latitude", "longitude"],
  });
  const latitude = coordinate(latitudeText);
  const longitude = coordinate(longitudeText);
  const tagged =
    latitude != null &&
    longitude != null &&
    isLatitude(latitude) &&
    isLongitude(longitude);

  /** Counts every change to the pin, one put back to where it was included. */
  const pinChanges = useRef(0);
  const countChange = () => {
    pinChanges.current += 1;
  };

  const tag = (point: { latitude: string; longitude: string }) => {
    countChange();
    const options = {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    };
    form.setValue("latitude", point.latitude, options);
    form.setValue("longitude", point.longitude, options);
  };

  const tagHere = async () => {
    setLocationNote(null);
    setLocating(true);
    const before = pinChanges.current;
    try {
      const here = await getDeviceLocation();
      // The pin was moved or typed while the device looked: theirs wins.
      if (pinChanges.current !== before) return;
      tag({
        latitude: here.latitude.toFixed(6),
        longitude: here.longitude.toFixed(6),
      });
      if (here.accuracyMetres != null)
        setLocationNote({
          error: false,
          text: `Found to within ${Math.ceil(here.accuracyMetres).toLocaleString("en-IN")} m. Drag the pin if it is off.`,
        });
    } catch (error) {
      if (pinChanges.current !== before) return;
      setLocationNote({
        error: true,
        text:
          error instanceof LocationError
            ? error.message
            : "Your location could not be found. Tap the map instead.",
      });
    } finally {
      setLocating(false);
    }
  };

  const pastePair = (event: ClipboardEvent<HTMLInputElement>) => {
    const pair = coordinatePair(event.clipboardData.getData("text"));
    if (pair == null) return;
    event.preventDefault();
    tag(pair);
  };

  const submit = form.handleSubmit(async (values) => {
    const input = {
      name: values.name,
      description: values.description === "" ? null : values.description,
      place: {
        address: values.address,
        city: values.city,
        stateCode: values.stateCode,
        pincode: values.pincode,
        latitude: Number(values.latitude),
        longitude: Number(values.longitude),
      },
    };
    try {
      const saved = await command.mutateAsync(
        location == null
          ? { kind: "create", input }
          : {
              kind: "update",
              id: location.id,
              input: { ...input, expectedUpdatedAt: location.updatedAt },
            },
      );
      if (saved != null && "id" in saved) onSaved(saved.id);
      onClose();
    } catch (error) {
      const { field, message } = fieldForCode(error, SERVER_FIELDS);
      form.setError(field ?? "root", { message });
    }
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
        <form
          noValidate
          className="min-w-0 space-y-5"
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <DialogHeader>
            <DialogTitle className="pr-8 break-words">
              {location == null ? "Add Location" : `Edit ${location.name}`}
            </DialogTitle>
            <DialogDescription>
              {place == null
                ? "Tag the place on the map, then write its address."
                : "Move the pin or change the address."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <div className="relative overflow-hidden rounded-xl border">
              <LocationPinMap
                latitude={tagged ? latitude : null}
                longitude={tagged ? longitude : null}
                near={near}
                onPick={(point) => {
                  setLocationNote(null);
                  tag({
                    latitude: point.latitude.toFixed(6),
                    longitude: point.longitude.toFixed(6),
                  });
                }}
              />
              {tagged ? null : (
                <p className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#13141b] px-3.5 py-2 text-sm font-medium whitespace-nowrap text-white">
                  Tap the map to drop a pin
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                className="absolute bottom-7 left-3 shadow-md sm:bottom-3"
                disabled={locating}
                onClick={() => {
                  void tagHere();
                }}
              >
                <LocateFixed aria-hidden="true" />
                {locating ? "Finding you…" : "Use my current location"}
              </Button>
            </div>
            <p
              role="status"
              className={
                locationNote?.error === true
                  ? "text-destructive text-sm empty:hidden"
                  : "text-muted-foreground text-sm empty:hidden"
              }
            >
              {locationNote?.text ?? ""}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-6">
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="location-latitude" required>
                Latitude
              </Label>
              <Input
                id="location-latitude"
                className="h-10 tabular-nums"
                autoComplete="off"
                inputMode="decimal"
                aria-required
                placeholder="10.994666"
                aria-invalid={errors.latitude != null}
                onPaste={pastePair}
                onInput={countChange}
                {...form.register("latitude")}
              />
            </div>
            <div className="space-y-1.5 sm:col-span-3">
              <Label htmlFor="location-longitude" required>
                Longitude
              </Label>
              <Input
                id="location-longitude"
                className="h-10 tabular-nums"
                autoComplete="off"
                inputMode="decimal"
                aria-required
                placeholder="77.021367"
                aria-invalid={errors.longitude != null}
                onPaste={pastePair}
                onInput={countChange}
                {...form.register("longitude")}
              />
            </div>
            {errors.latitude == null && errors.longitude == null ? null : (
              <div className="col-span-full -mt-2">
                <FieldError
                  message={
                    errors.latitude?.message ?? errors.longitude?.message
                  }
                />
              </div>
            )}
            <div className="col-span-full space-y-1.5">
              <Label htmlFor="location-name" required>
                Location name
              </Label>
              <Input
                id="location-name"
                className="h-10"
                autoComplete="off"
                aria-required
                placeholder="Block A"
                aria-invalid={errors.name != null}
                {...form.register("name")}
              />
              <FieldError message={errors.name?.message} />
            </div>
            <div className="col-span-full space-y-1.5">
              <Label htmlFor="location-address" required>
                Address
              </Label>
              <Textarea
                id="location-address"
                rows={2}
                aria-required
                placeholder="Plot or survey number, street, area"
                aria-invalid={errors.address != null}
                {...form.register("address")}
              />
              <FieldError message={errors.address?.message} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="location-city" required>
                City or town
              </Label>
              <Input
                id="location-city"
                className="h-10"
                autoComplete="off"
                aria-required
                aria-invalid={errors.city != null}
                {...form.register("city")}
              />
              <FieldError message={errors.city?.message} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="location-state" required>
                State
              </Label>
              <Controller
                name="stateCode"
                control={form.control}
                render={({ field }) => (
                  <Select
                    items={STATE_ITEMS}
                    value={field.value === "" ? null : field.value}
                    onValueChange={(value) => {
                      if (value != null) field.onChange(value);
                    }}
                  >
                    <SelectTrigger
                      id="location-state"
                      ref={field.ref}
                      className="w-full min-w-0"
                      aria-required
                      aria-invalid={errors.stateCode != null}
                    >
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent
                      align="start"
                      alignItemWithTrigger={false}
                      aria-label="States"
                    >
                      {STATE_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError message={errors.stateCode?.message} />
            </div>
            <div className="col-span-full space-y-1.5 sm:col-span-2">
              <Label htmlFor="location-pincode" required>
                PIN code
              </Label>
              <Input
                id="location-pincode"
                className="h-10 tabular-nums"
                autoComplete="off"
                inputMode="numeric"
                aria-required
                placeholder="641005"
                aria-invalid={errors.pincode != null}
                {...form.register("pincode")}
              />
              <FieldError message={errors.pincode?.message} />
            </div>
            <div className="col-span-full space-y-1.5">
              <Label htmlFor="location-description">
                Description
                <span className="text-muted-foreground font-normal">
                  {" "}
                  (optional)
                </span>
              </Label>
              <Input
                id="location-description"
                className="h-10"
                autoComplete="off"
                placeholder="Beside the substation"
                aria-invalid={errors.description != null}
                {...form.register("description")}
              />
              <FieldError message={errors.description?.message} />
            </div>
          </div>

          <FormAlert message={errors.root?.message} />
          <DialogFooter>
            {onRemove == null ? null : (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive sm:mr-auto"
                onClick={onRemove}
              >
                <Trash2 aria-hidden="true" />
                Remove Location
              </Button>
            )}
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={command.isPending}>
              {command.isPending ? "Saving…" : "Save Location"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
