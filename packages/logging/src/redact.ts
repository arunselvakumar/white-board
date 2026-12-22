const MAX_TEXT_LENGTH = 1000;

/** Cuts `text` at 1000 characters. */
export function cut(text: string, max = MAX_TEXT_LENGTH): string {
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * Takes personal data and secrets out of an error's text. Errors quote what
 * they failed on: Postgres names the duplicate email, a failed fetch its
 * signed URL.
 */
export function redact(text: string): string {
  return (
    text
      // Postgres: Key (email)=(asha@example.com) already exists.
      .replace(/\bKey \(([^)]*)\)=\((?:[^)]*)\)/g, "Key ($1)=([redacted])")
      .replace(/(https?:\/\/[^\s?#"'`<>)]+)[?#][^\s"'`<>)]*/g, "$1?[redacted]")
      .replace(/(\/[\w./[\]-]*)\?[^\s"'`<>)]+/g, "$1?[redacted]")
      .replace(/[^\s@"'`<>()=,;:]+@[^\s@"'`<>()=,;:]+\.[a-z]{2,}/gi, "[email]")
      .replace(/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, "$1 [redacted]")
      // Mobiles, Aadhaar and bank account numbers. The look-arounds leave
      // the digit groups of a UUID alone.
      .replace(/(?<![\w-])\+?\d(?:[ -]?\d){9,17}(?![\w-])/g, "[number]")
  );
}
