import type { ReactNode } from "react";
import { cn } from "@repo/ui/lib/utils";

/**
 * A form's fields, which the viewer's Role may only let them view. A field's
 * placeholder is an example, so it is hidden then: a blank field reads as
 * blank, not as someone's number. Checkboxes, switches and radios are not
 * native controls; give those `disabled` themselves.
 */
export function RoleFieldset({
  canUpdate,
  children,
}: {
  canUpdate: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset
      disabled={!canUpdate}
      className={cn(
        "min-w-0",
        !canUpdate &&
          "[&_input]:placeholder:text-transparent [&_textarea]:placeholder:text-transparent",
      )}
    >
      {children}
    </fieldset>
  );
}

/** Stands where Save would be, on a form the viewer's Role can only view. */
export function ViewOnlyNote() {
  return (
    <p className="text-muted-foreground text-sm">
      Your Role can view this but not change it. Ask the Owner if you need to.
    </p>
  );
}
