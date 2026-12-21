import { Skeleton } from "@repo/ui/components/skeleton";
import { SkeletonGroup } from "@repo/ui/components/skeleton-kit";

/**
 * `LocationPicker` while the Project's Locations load: its label and the
 * Location select (ADR-0047).
 */
export function LocationPickerSkeleton({
  label = "Location",
  size = "lg",
}: {
  label?: string;
  /** The select's size: `lg` (h-10) on pages, `default` (h-8) in dialogs. */
  size?: "lg" | "default";
}) {
  return (
    <SkeletonGroup label={`Loading ${label}`} className="min-w-0 space-y-1.5">
      <p className="text-sm leading-none font-medium">Location</p>
      <Skeleton className={size === "lg" ? "h-10 w-full" : "h-8 w-full"} />
    </SkeletonGroup>
  );
}
