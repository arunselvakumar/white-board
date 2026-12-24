import { normalizeMobile } from "@repo/auth/construction/mobile";
import { z } from "zod";

/** What someone signs in with: their email, or their mobile in E.164. */
export type SignInIdentifier =
  { kind: "email"; email: string } | { kind: "mobile"; mobile: string };

const emailSchema = z.email();

/**
 * Which of the two was typed; null when it is neither. An `@` makes it an
 * email whatever else is in it, so `9876543210@gmail.com` is one.
 */
export function signInIdentifier(typed: string): SignInIdentifier | null {
  const value = typed.trim();
  if (value.includes("@"))
    return emailSchema.safeParse(value).success
      ? { kind: "email", email: value }
      : null;
  const mobile = normalizeMobile(value);
  return mobile == null ? null : { kind: "mobile", mobile };
}

/** Whether it reads as a mobile, half typed or mistyped included. */
export function looksLikeMobile(typed: string): boolean {
  return /\d/.test(typed) && !/[\p{L}@]/u.test(typed);
}

/** What to tell someone whose email or mobile cannot be used; else null. */
export function signInIdentifierProblem(typed: string): string | null {
  if (typed.trim() === "") return "Enter your email or mobile number";
  if (signInIdentifier(typed) != null) return null;
  if (typed.includes("@")) return "Enter a valid email address";
  if (looksLikeMobile(typed)) return "Enter a valid 10-digit mobile number";
  return "Enter your email or 10-digit mobile number";
}
