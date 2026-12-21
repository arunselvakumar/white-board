import { Badge } from "@repo/ui/components/badge";

import type { EmployeeResponse } from "@/src/queries/employees";

/** Where an Employee's sign-in stands (ADR CM-0061 §2). */
export type SignInStatus = NonNullable<EmployeeResponse["signIn"]>["status"];

const LABELS: Record<SignInStatus, string> = {
  joining_pending: "Joining Pending",
  active: "Active",
  rejected: "Declined",
  left: "Left",
};

const VARIANTS = {
  joining_pending: "secondary",
  active: "default",
  rejected: "outline",
  left: "outline",
} as const satisfies Record<SignInStatus, string>;

export function MemberStatusBadge({ status }: { status: SignInStatus }) {
  return <Badge variant={VARIANTS[status]}>{LABELS[status]}</Badge>;
}
