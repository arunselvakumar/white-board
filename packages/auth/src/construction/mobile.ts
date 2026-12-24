/**
 * Mobile numbers are Indian (ADR CM-0079): ten digits starting 6–9, stored
 * in E.164 as `+91` and the ten digits.
 */
const INDIA = /^\+91[6-9]\d{9}$/;

/** The same number as people type it, once the separators are gone. */
const TYPED = /^(?:\+91|91|0)?([6-9]\d{9})$/;

/** Spaces, dashes, dots, brackets, and the invisible marks contacts apps copy. */
const SEPARATORS = /[\s\p{Pd}\p{Cf}.()]/gu;

/** Whether `value` is a mobile as it is stored. */
export function isValidMobile(value: string): boolean {
  return INDIA.test(value);
}

/**
 * `98765 43210`, `+91-98765-43210`, `09876543210` → `+919876543210`. Null
 * for anything else, another country's number included.
 */
export function normalizeMobile(raw: string): string | null {
  const digits = TYPED.exec(raw.replace(SEPARATORS, ""))?.[1];
  return digits == null ? null : `+91${digits}`;
}

/** Better Auth needs an email on every User; a mobile sign-up gets this one. */
export function placeholderEmailFor(mobile: string): string {
  return `${mobile.replace(/[^\d]/g, "")}@mobile.invalid`;
}

export function isPlaceholderEmail(email: string): boolean {
  return email.endsWith("@mobile.invalid");
}

/** `+91 98765 43210` for screens. */
export function formatMobile(mobile: string): string {
  if (INDIA.test(mobile)) return `+91 ${mobile.slice(3, 8)} ${mobile.slice(8)}`;
  return mobile;
}
