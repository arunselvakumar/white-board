import type { CalendarDate } from "@/src/shared-kernel/calendar-date";

import {
  column,
  type Cell,
  type ReportBody,
  type ReportColumn,
} from "./report-document";
import { dateLabel } from "./report-period";

/**
 * The sales reports (CM-1008, ADR CM-0022 §11). The source
 * (`src/composition/sales-report-source.ts`) applies sales' rules and
 * hands over printable words; the builders only lay them out. No money
 * in M10.
 */

export type InquiryReportRow = {
  inquiryDate: CalendarDate;
  name: string;
  mobile: string | null;
  /** "Hot", "Warm", "Cold". */
  interestType: string | null;
  /** The unit type in words ("2BHK"). */
  interestedIn: string | null;
  leadSource: string | null;
  stage: string | null;
  /** "Open", "Converted", "Lost". */
  status: string;
  /** "18 Oct 2026, 10:30" or a date alone, in the Company's time zone. */
  nextFollowUp: string | null;
  assignee: string | null;
  leadOwner: string | null;
  lostReason: string | null;
  remarks: string | null;
};

export const INQUIRY_REPORT_STATUSES = ["Open", "Converted", "Lost"] as const;

/**
 * Inquiry Report (CM-1008): the inquiries of the period by Inquiry Date,
 * oldest first, with the ADR's columns; a count by status under it.
 * Without View all it holds only the requester's own, assigned and
 * Lead Owner inquiries, and says so.
 */
export function buildInquiryReport(input: {
  inquiries: readonly InquiryReportRow[];
  own: boolean;
  filters: readonly string[];
}): ReportBody {
  const columns: ReportColumn[] = [
    column("Inquiry Date", "text", 12),
    column("Name", "text", 20),
    column("Mobile", "text", 15),
    column("Interest Type", "text", 9),
    column("Interested In", "text", 16),
    column("Lead Source", "text", 14),
    column("Stage", "text", 13),
    column("Status", "text", 10),
    column("Next follow-up", "text", 17),
    column("Assignee", "text", 15),
    column("Lead Owner", "text", 15),
    column("Lost Reason", "text", 14),
    column("Remarks", "text", 28),
  ];
  const inquiries = [...input.inquiries].sort(
    (a, b) =>
      a.inquiryDate.localeCompare(b.inquiryDate) ||
      a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
  const rows: Cell[][] = inquiries.map((inquiry) => [
    dateLabel(inquiry.inquiryDate),
    inquiry.name,
    inquiry.mobile,
    inquiry.interestType,
    inquiry.interestedIn,
    inquiry.leadSource,
    inquiry.stage,
    inquiry.status,
    inquiry.nextFollowUp,
    inquiry.assignee,
    inquiry.leadOwner,
    inquiry.lostReason,
    inquiry.remarks,
  ]);
  return {
    title: "Inquiry Report",
    notes: [
      "Inquiries with an Inquiry Date in the period, oldest first.",
      ...(input.own
        ? [
            "Only the inquiries you created, are assigned to or own as Lead Owner (you do not have View all).",
          ]
        : []),
      ...input.filters,
    ],
    tables: [
      {
        name: "Inquiries",
        columns,
        rows,
        totals: columns.map((_, index) =>
          index === 0
            ? "Total"
            : index === 1
              ? `${String(rows.length)} ${rows.length === 1 ? "inquiry" : "inquiries"}`
              : null,
        ),
      },
      {
        name: "By status",
        columns: [column("Status", "text", 18), column("Count", "count", 8)],
        rows: INQUIRY_REPORT_STATUSES.map((status) => [
          status,
          inquiries.filter((row) => row.status === status).length,
        ]),
        totals: ["Total", rows.length],
      },
    ],
  };
}
