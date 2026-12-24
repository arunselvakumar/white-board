/**
 * An Indian phone number as typed, a landline or a mobile: at least six
 * digits, with spaces, dashes or brackets, and no country code but `+91`
 * (ADR CM-0079). A field that takes a mobile alone uses `normalizeMobile`.
 */
export function isIndianPhone(value: string): boolean {
  return (
    /^(?:\+\s?91)?[\d\s()-]+$/.test(value) &&
    value.replace(/\D/g, "").length >= 6
  );
}
