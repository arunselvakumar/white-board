import type { LucideIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";
import { cn } from "@repo/ui/lib/utils";

import { initialsOf } from "@/app/app/_components/check-in/check-in-format";

/** Tints that tell people apart at a glance; the text keeps its contrast. */
const TINTS = [
  "bg-[color-mix(in_oklab,var(--chart-1)_22%,var(--card))] text-[color-mix(in_oklab,var(--chart-1),var(--foreground)_55%)]",
  "bg-[color-mix(in_oklab,var(--chart-2)_22%,var(--card))] text-[color-mix(in_oklab,var(--chart-2),var(--foreground)_55%)]",
  "bg-[color-mix(in_oklab,var(--chart-3)_22%,var(--card))] text-[color-mix(in_oklab,var(--chart-3),var(--foreground)_55%)]",
  "bg-[color-mix(in_oklab,var(--chart-4)_22%,var(--card))] text-[color-mix(in_oklab,var(--chart-4),var(--foreground)_55%)]",
  "bg-[color-mix(in_oklab,var(--chart-5)_22%,var(--card))] text-[color-mix(in_oklab,var(--chart-5),var(--foreground)_55%)]",
] as const;

function tintOf(name: string): string {
  let sum = 0;
  for (const letter of name) sum += letter.codePointAt(0) ?? 0;
  return TINTS[sum % TINTS.length] ?? TINTS[0];
}

/** A person's initials, with what they did in the corner. */
export function FeedAvatar({
  name,
  icon: Icon,
  className,
}: {
  /** Null when who it was is not known. */
  name: string | null;
  icon?: LucideIcon;
  /** Size; `size-10` by default. */
  className?: string;
}) {
  return (
    <span aria-hidden="true" className="relative shrink-0 self-start">
      <Avatar className={cn("size-10 after:hidden", className)}>
        <AvatarFallback
          className={cn(
            "text-[13px] font-bold",
            name == null ? "" : tintOf(name),
          )}
        >
          {name == null ? "?" : initialsOf(name)}
        </AvatarFallback>
      </Avatar>
      {Icon == null ? null : (
        <span className="bg-muted text-foreground ring-card absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full ring-2">
          <Icon className="size-3" />
        </span>
      )}
    </span>
  );
}
