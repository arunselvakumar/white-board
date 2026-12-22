const ID_SEGMENT =
  /^(?:[0-9a-f]{8}-[0-9a-f-]{27}|\d+|\d{4}-\d{2}-\d{2}|(?=.*\d)[\w.~%-]{12,}|[\w.~%-]{25,})$/i;

/**
 * A path with its ids, dates and tokens replaced: `/app/projects/[id]`. The
 * browser has no route pattern to log, and a raw path can carry an
 * invitation token. The query and hash are dropped.
 */
export function routeTemplate(path: string): string {
  const pathname = path.replace(/^https?:\/\/[^/]+/i, "").split(/[?#]/)[0];
  return (pathname ?? "")
    .split("/")
    .map((segment) => (ID_SEGMENT.test(segment) ? "[id]" : segment))
    .join("/")
    .slice(0, 200);
}
