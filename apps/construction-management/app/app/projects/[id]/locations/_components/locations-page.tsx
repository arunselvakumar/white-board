"use client";

import { useSuspenseQuery } from "@tanstack/react-query";
import { MapPinIcon } from "@phosphor-icons/react/ssr";
import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { Button } from "@repo/ui/components/button";

import { FormAlert } from "@/components/auth/form-alert";
import { ConfirmDeleteDialog } from "@/app/app/_components/masters/master-list-parts";
import {
  locationsQuery,
  useLocationCommand,
  type ProjectLocation,
} from "@/src/queries/project-structure";

import {
  SectionHeader,
  StructureEmpty,
  saveProblem,
} from "@/app/app/projects/[id]/_components/structure/structure-parts";
import { LocationMapSkeleton } from "@/app/app/projects/[id]/_components/structure/structure-skeletons";

import { LocationDialog } from "./location-dialog";
import { LocationRow } from "./location-row";
import type { LocationsMapProps, MapLocation } from "./locations-map";

const LocationsMap = dynamic<LocationsMapProps>(
  () => import("./locations-map"),
  {
    ssr: false,
    loading: () => (
      <LocationMapSkeleton className="h-72 w-full rounded-none sm:h-96" />
    ),
  },
);

/** What a Team Member may do here; reading is a given on this screen. */
export type LocationsAccess = {
  create: boolean;
  update: boolean;
  delete: boolean;
};

function countLine(total: number, tagged: number): string {
  const locations = total === 1 ? "1 Location" : `${String(total)} Locations`;
  return tagged === total
    ? locations
    : `${locations}, ${String(tagged)} on the map`;
}

/**
 * The Locations screen: every tagged Location on a map, and their addresses
 * below in the Team Member's order (ADR CM-0074). Add, edit, move and remove
 * follow the `projects.locations` flags.
 */
export function LocationsPage({
  projectId,
  access,
}: {
  projectId: string;
  access: LocationsAccess;
}) {
  const { data } = useSuspenseQuery(locationsQuery(projectId));
  const command = useLocationCommand(projectId);
  const [editing, setEditing] = useState<ProjectLocation | "new" | null>(null);
  const [deleting, setDeleting] = useState<ProjectLocation | null>(null);
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [listError, setListError] = useState<string | undefined>();
  /** Undefined until one is chosen: the first tagged Location is open. */
  const [chosen, setChosen] = useState<string | null | undefined>();
  const items = data.items;

  const pins = useMemo(
    () =>
      items.flatMap((item, index): MapLocation[] =>
        item.place == null
          ? []
          : [
              {
                id: item.id,
                name: item.name,
                number: index + 1,
                latitude: item.place.latitude,
                longitude: item.place.longitude,
              },
            ],
      ),
    [items],
  );
  const openId = chosen === undefined ? (pins[0]?.id ?? null) : chosen;
  const near = items.reduce<ProjectLocation["place"]>(
    (last, item) => item.place ?? last,
    null,
  );

  const addButton = (
    <Button
      type="button"
      onClick={() => {
        setEditing("new");
      }}
    >
      <Plus aria-hidden="true" />
      Add Location
    </Button>
  );

  const move = (location: ProjectLocation, direction: "up" | "down") => {
    setListError(undefined);
    command.mutate(
      { kind: "move", id: location.id, direction },
      {
        onError: (error) => {
          setListError(saveProblem(error).message);
        },
      },
    );
  };

  const askRemove = (location: ProjectLocation) => {
    setDeleteError(undefined);
    setDeleting(location);
  };

  return (
    <div className="w-full max-w-5xl space-y-5 p-6 max-sm:px-4">
      <SectionHeader
        title="Locations"
        meta={
          items.length === 0 ? undefined : countLine(items.length, pins.length)
        }
        actions={access.create && items.length > 0 ? addButton : null}
      />
      {items.length === 0 ? (
        <StructureEmpty
          icon={MapPinIcon}
          tone="teal"
          title={
            access.create
              ? "Name the places on this Project"
              : "No Locations on this Project yet"
          }
          description={
            access.create
              ? "Tag the places where work happens on the map, such as “Block A” or “Culvert C3”, with their address."
              : "The places of this Project show here once they are added."
          }
          action={access.create ? addButton : undefined}
        />
      ) : (
        <>
          <FormAlert message={listError} />
          <div className="bg-card divide-y overflow-hidden rounded-xl border">
            {pins.length === 0 ? null : (
              <LocationsMap
                locations={pins}
                selectedId={openId}
                onSelect={setChosen}
              />
            )}
            <ol aria-label="Locations" className="divide-y">
              {items.map((location, index) => (
                <LocationRow
                  key={location.id}
                  location={location}
                  number={index + 1}
                  open={location.id === openId && location.place != null}
                  onToggle={() => {
                    setChosen(location.id === openId ? null : location.id);
                  }}
                  {...(access.update
                    ? {
                        onEdit: () => {
                          setEditing(location);
                        },
                        onMoveUp: {
                          disabled: index === 0 || command.isPending,
                          run: () => {
                            move(location, "up");
                          },
                        },
                        onMoveDown: {
                          disabled:
                            index === items.length - 1 || command.isPending,
                          run: () => {
                            move(location, "down");
                          },
                        },
                      }
                    : {})}
                  {...(access.delete
                    ? {
                        onRemove: () => {
                          askRemove(location);
                        },
                      }
                    : {})}
                />
              ))}
            </ol>
          </div>
        </>
      )}
      {editing == null ? null : (
        <LocationDialog
          projectId={projectId}
          location={editing === "new" ? null : editing}
          near={near}
          onSaved={setChosen}
          {...(editing !== "new" && access.delete
            ? {
                onRemove: () => {
                  askRemove(editing);
                },
              }
            : {})}
          onClose={() => {
            setEditing(null);
          }}
        />
      )}
      <ConfirmDeleteDialog
        name={deleting?.name ?? null}
        verb="Remove"
        description="Site entries can no longer name it. It goes for everyone."
        error={deleteError}
        pending={command.isPending}
        onClose={() => {
          setDeleting(null);
        }}
        onConfirm={() => {
          if (deleting == null) return;
          command.mutate(
            { kind: "delete", id: deleting.id },
            {
              onSuccess: () => {
                setDeleting(null);
                setEditing(null);
                if (deleting.id === chosen) setChosen(undefined);
              },
              onError: (error) => {
                setDeleteError(saveProblem(error).message);
              },
            },
          );
        }}
      />
    </div>
  );
}
