import { z } from "zod";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

/** A Temporary Password an admin sets: 8 to 128 characters, not trimmed. */
export const temporaryPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${String(PASSWORD_MIN)} characters`)
  .max(PASSWORD_MAX, `Use at most ${String(PASSWORD_MAX)} characters`);

/**
 * What they can sign in with, in words: "their mobile or email" when they
 * have both (ADR CM-0061 §2).
 */
export function signInWays(contact: {
  mobile: string | null;
  email: string | null;
}): string {
  const mobile = (contact.mobile ?? "").trim() !== "";
  const email = (contact.email ?? "").trim() !== "";
  if (mobile && !email) return "their mobile";
  if (email && !mobile) return "their email";
  return "their mobile or email";
}
