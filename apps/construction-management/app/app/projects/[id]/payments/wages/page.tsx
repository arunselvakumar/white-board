import type { Metadata } from "next";

import { viewerCan } from "@/app/app/_lib/viewer-can";
import { PaymentsPage } from "@/app/app/projects/[id]/payments/wages/_components/payments-page";

export const metadata: Metadata = { title: "Employee & Vendor payments" };

/** Wage payments and balances, a tab of Payments. */
export default async function ProjectWagesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const on = { projectId: id };
  const [payEmployee, cancelEmployee, payVendor, cancelVendor] =
    await Promise.all([
      viewerCan("labour.labour", "create", on),
      viewerCan("labour.labour", "delete", on),
      viewerCan("labour.vendor", "create", on),
      viewerCan("labour.vendor", "delete", on),
    ]);
  return (
    <PaymentsPage
      projectId={id}
      access={{
        employee: { pay: payEmployee, cancel: cancelEmployee },
        vendor: { pay: payVendor, cancel: cancelVendor },
      }}
    />
  );
}
