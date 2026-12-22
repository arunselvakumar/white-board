import { logWarning } from "@repo/logging";

/** A report still prints without an image that cannot be read. */
export function skipImage(error: unknown): null {
  logWarning("A report image could not be read", error);
  return null;
}
