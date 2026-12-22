"use client";

import { useId } from "react";
import { Checkbox } from "@repo/ui/components/checkbox";

/** Above a Teams pop-up's list: ticks or unticks every row listed, and no other. */
export function SelectAllRow({
  listed,
  chosen,
  isPartial,
  disabled,
  onToggle,
}: {
  /** The rows listed now; none, and there is nothing to select. */
  listed: readonly { id: string }[];
  chosen: { has: (id: string) => boolean };
  /** A search or a limit leaves some rows out. */
  isPartial: boolean;
  disabled: boolean;
  onToggle: (checked: boolean) => void;
}) {
  const id = useId();
  if (listed.length === 0) return null;
  const chosenHere = listed.filter((item) => chosen.has(item.id)).length;
  const allChosen = chosenHere === listed.length;
  return (
    <label
      htmlFor={id}
      className="bg-muted/30 hover:bg-muted/50 flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium"
    >
      <Checkbox
        id={id}
        checked={allChosen}
        disabled={disabled}
        indeterminate={chosenHere > 0 && !allChosen}
        onCheckedChange={onToggle}
      />
      {isPartial ? "Select all shown" : "Select all"}
    </label>
  );
}
