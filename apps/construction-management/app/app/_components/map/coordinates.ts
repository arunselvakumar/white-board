import type { GeoPoint } from "@/src/shared-kernel/geo";

/** Parsed coordinates, or null while a field is blank or not a number. */
export function coordinate(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === "" || !/^-?\d+(\.\d+)?$/.test(trimmed)) return null;
  return Number(trimmed);
}

/** "10.994666, 77.021367": how a point is shown and copied. */
export function coordinatesText(point: GeoPoint): string {
  return `${point.latitude.toFixed(6)}, ${point.longitude.toFixed(6)}`;
}

/** A pasted "10.994666, 77.021367", as map apps copy it; null for anything else. */
export function coordinatePair(
  text: string,
): { latitude: string; longitude: string } | null {
  const [latitude, longitude, ...rest] = text
    .split(",")
    .map((part) => part.trim());
  if (latitude == null || longitude == null || rest.length > 0) return null;
  if (coordinate(latitude) == null || coordinate(longitude) == null)
    return null;
  return { latitude, longitude };
}
