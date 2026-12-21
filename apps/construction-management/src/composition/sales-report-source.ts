import { prisma, type PrismaClient } from "@repo/construction-db";

import { salesDirectory } from "@/src/composition/sales-directory";
import type { SalesReportSource } from "@/src/reporting/application/ports";
import { fromStoredFollowUpAt } from "@/src/sales/domain/sales-time";
import {
  INQUIRY_STATUS_LABELS,
  INTEREST_TYPE_LABELS,
} from "@/src/sales/domain/sales-terms";
import { inquiryVisibilityWhere } from "@/src/sales/infrastructure/inquiry-store";
import {
  calendarDateFromDb,
  calendarDateToDb,
} from "@/src/shared-kernel/calendar-date";
import { companyTimezone } from "@/src/shared-kernel/company-today";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** `2026-10-18` and `10:30` → "18 Oct 2026, 10:30". */
function followUpWords(value: { date: string; time: string | null }): string {
  const [year = "", month = "", day = ""] = value.date.split("-");
  const date = `${String(Number(day))} ${MONTHS[Number(month) - 1] ?? ""} ${year}`;
  return value.time == null ? date : `${date}, ${value.time}`;
}

const NAMED = { id: true, name: true } as const;

/**
 * The sales reports' read model (CM-1008, ADR CM-0022 §11): inquiries
 * with their lists' and Team Members' names (View all as the list), the
 * members through the `SalesDirectory`. Lives in composition because it
 * crosses contexts.
 */
export function createSalesReportSource(
  db: PrismaClient = prisma,
): SalesReportSource {
  return {
    async inquiries(workspaceId, projectId, filter) {
      const and = [
        inquiryVisibilityWhere(filter.own),
        ...(filter.interestType == null
          ? []
          : [{ interestType: filter.interestType }]),
        ...(filter.leadSourceId == null
          ? []
          : [{ leadSourceId: filter.leadSourceId }]),
        ...(filter.funnelStageId == null
          ? []
          : [{ funnelStageId: filter.funnelStageId }]),
        ...(filter.status == null ? [] : [{ status: filter.status }]),
        ...(filter.lostReasonId == null
          ? []
          : [{ lostReasonId: filter.lostReasonId }]),
        ...(filter.assigneeMemberId == null
          ? []
          : [{ assigneeMemberId: filter.assigneeMemberId }]),
      ];
      const [rows, timeZone] = await Promise.all([
        db.constructionSalesInquiry.findMany({
          where: {
            workspaceId,
            projectId,
            deletedAt: null,
            inquiryDate: {
              gte: calendarDateToDb(filter.range.from),
              lte: calendarDateToDb(filter.range.to),
            },
            AND: and,
          },
          orderBy: [{ inquiryDate: "asc" }, { createdAt: "asc" }],
        }),
        companyTimezone(db, workspaceId),
      ]);
      const ids = (pick: (row: (typeof rows)[number]) => string | null) => [
        ...new Set(
          rows.flatMap((row) => (pick(row) == null ? [] : [pick(row) ?? ""])),
        ),
      ];
      const scope = { workspaceId, projectId };
      const [stages, sources, reasons, members] = await Promise.all([
        db.constructionSalesFunnelStage.findMany({
          where: scope,
          select: NAMED,
        }),
        db.constructionSalesLeadSource.findMany({
          where: scope,
          select: NAMED,
        }),
        db.constructionSalesLostReason.findMany({
          where: scope,
          select: NAMED,
        }),
        salesDirectory.members(db, workspaceId, projectId, [
          ...ids((row) => row.assigneeMemberId),
          ...ids((row) => row.leadOwnerMemberId),
          ...(filter.assigneeMemberId == null ? [] : [filter.assigneeMemberId]),
        ]),
      ]);
      const nameOf = (list: readonly { id: string; name: string }[]) => {
        const map = new Map(list.map((item) => [item.id, item.name]));
        return (id: string | null) =>
          id == null ? null : (map.get(id) ?? null);
      };
      const stage = nameOf(stages);
      const source = nameOf(sources);
      const reason = nameOf(reasons);
      const member = (id: string | null) =>
        id == null ? null : (members.get(id)?.name ?? null);
      const filterNames = [
        ...(filter.interestType == null
          ? []
          : [`Interest Type: ${INTEREST_TYPE_LABELS[filter.interestType]}.`]),
        ...(filter.leadSourceId == null
          ? []
          : [
              `Lead Source: ${source(filter.leadSourceId) ?? "a removed source"}.`,
            ]),
        ...(filter.funnelStageId == null
          ? []
          : [`Stage: ${stage(filter.funnelStageId) ?? "a removed stage"}.`]),
        ...(filter.status == null
          ? []
          : [`Status: ${INQUIRY_STATUS_LABELS[filter.status]}.`]),
        ...(filter.lostReasonId == null
          ? []
          : [
              `Lost Reason: ${reason(filter.lostReasonId) ?? "a removed reason"}.`,
            ]),
        ...(filter.assigneeMemberId == null
          ? []
          : [
              `Assignee: ${member(filter.assigneeMemberId) ?? "a former member"}.`,
            ]),
      ];
      return {
        filterNames,
        rows: rows.map((row) => {
          const next = fromStoredFollowUpAt(
            { at: row.nextFollowUpAt, hasTime: row.nextFollowUpHasTime },
            timeZone,
          );
          return {
            inquiryDate: calendarDateFromDb(row.inquiryDate),
            name: row.name,
            mobile: row.mobile,
            interestType:
              row.interestType == null
                ? null
                : INTEREST_TYPE_LABELS[row.interestType],
            interestedIn:
              row.interestedUnitType === "" ? null : row.interestedUnitType,
            leadSource: source(row.leadSourceId),
            stage: stage(row.funnelStageId),
            status: INQUIRY_STATUS_LABELS[row.status],
            nextFollowUp:
              row.status !== "open" || next == null
                ? null
                : followUpWords(next),
            assignee: member(row.assigneeMemberId),
            leadOwner: member(row.leadOwnerMemberId),
            lostReason: reason(row.lostReasonId),
            remarks: row.remarks,
          };
        }),
      };
    },
  };
}
