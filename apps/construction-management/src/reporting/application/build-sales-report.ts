import type { ReportBody } from "../domain/report-document";
import type { ReportJob, ReportParams } from "../domain/report-job";
import { buildInquiryReport } from "../domain/sales-reports";
import type { SalesReportSource } from "./ports";

export type SalesReportParams = Extract<
  ReportParams,
  { kind: "inquiry_report" }
>;

/** The sales table reports (CM-1008); wide, so they print on A3. */
export const SALES_TABLE_KINDS: readonly ReportJob["kind"][] = [
  "inquiry_report",
];

/** The body of a sales report (CM-1008). */
export async function salesReportBody(
  job: ReportJob,
  params: SalesReportParams,
  source: SalesReportSource | undefined,
): Promise<ReportBody> {
  if (source == null) throw new Error("The sales report source is not wired.");
  const inquiries = await source.inquiries(
    job.workspaceId,
    job.projectId ?? "",
    {
      range: { from: params.from, to: params.to },
      interestType: params.interestType,
      leadSourceId: params.leadSourceId,
      funnelStageId: params.funnelStageId,
      status: params.status,
      lostReasonId: params.lostReasonId,
      assigneeMemberId: params.assigneeMemberId,
      own: params.own,
    },
  );
  return buildInquiryReport({
    inquiries: inquiries.rows,
    own: params.own != null,
    filters: inquiries.filterNames,
  });
}
