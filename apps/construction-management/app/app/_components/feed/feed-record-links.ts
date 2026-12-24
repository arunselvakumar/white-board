import { type AppHref, pageHref } from "@/lib/page-href";
import type { FeedEntry } from "@/src/queries/activity";

type FeedRecord = Extract<FeedEntry, { kind: "record" }>["records"][number];

/** Records whose page needs only their own id. */
const COMPANY_PAGES: Readonly<Record<string, (id: string) => AppHref>> = {
  project: (id) => pageHref("/app/projects/[id]", { id }),
  employee: (id) => pageHref("/app/staff/employees/[id]", { id }),
  vendor: (id) => pageHref("/app/staff/vendors/[id]", { id }),
  role: (id) => pageHref("/app/staff/roles/[id]", { id }),
  salary_structure: (id) =>
    pageHref("/app/hrms/configuration/salary-structures/[id]", { id }),
  store: (id) => pageHref("/app/workspace/central-store/[id]", { id }),
  delivery_note: (id) =>
    pageHref("/app/workspace/central-store/delivery-notes/[id]", { id }),
  prospect_company: (id) => pageHref("/app/marketing/companies/[id]", { id }),
  marketing_visit: (id) => pageHref("/app/marketing/visits/[id]", { id }),
  contractor: (id) => pageHref("/app/masters/contractors/[id]", { id }),
  supplier: (id) => pageHref("/app/masters/suppliers/[id]", { id }),
  other_party: (id) => pageHref("/app/masters/other-parties/[id]", { id }),
  material: (id) => pageHref("/app/masters/materials/[id]", { id }),
  equipment: (id) => pageHref("/app/masters/equipments/[id]", { id }),
};

/** Records whose page is inside their Project's. */
const PROJECT_PAGES: Readonly<
  Record<string, (id: string, recordId: string) => AppHref>
> = {
  worksheet: (id, worksheetId) =>
    pageHref("/app/projects/[id]/worksheets/[worksheetId]", {
      id,
      worksheetId,
    }),
  equipment_sheet: (id, sheetId) =>
    pageHref("/app/projects/[id]/equipment/usage-sheets/[sheetId]", {
      id,
      sheetId,
    }),
  hindrance: (id, hindranceId) =>
    pageHref("/app/projects/[id]/hindrances/[hindranceId]", {
      id,
      hindranceId,
    }),
  drawing_album: (id, albumId) =>
    pageHref("/app/projects/[id]/drawings/[albumId]", { id, albumId }),
  testing_item: (id, itemId) =>
    pageHref("/app/projects/[id]/testing-reports/[itemId]", { id, itemId }),
  task: (id, taskId) =>
    pageHref("/app/projects/[id]/tasks/[taskId]", { id, taskId }),
  issue: (id, issueId) =>
    pageHref("/app/projects/[id]/issues/[issueId]", { id, issueId }),
  inspection: (id, inspectionId) =>
    pageHref("/app/projects/[id]/inspections/[inspectionId]", {
      id,
      inspectionId,
    }),
  purchase_request: (id, prId) =>
    pageHref("/app/projects/[id]/materials/purchase-requests/[prId]", {
      id,
      prId,
    }),
  purchase_order: (id, poId) =>
    pageHref("/app/projects/[id]/materials/purchase-orders/[poId]", {
      id,
      poId,
    }),
  goods_receipt: (id, grnId) =>
    pageHref("/app/projects/[id]/materials/goods-received/[grnId]", {
      id,
      grnId,
    }),
  material_request: (id, requestId) =>
    pageHref("/app/projects/[id]/materials/material-requests/[requestId]", {
      id,
      requestId,
    }),
  material_transfer: (id, transferId) =>
    pageHref("/app/projects/[id]/materials/transfers/[transferId]", {
      id,
      transferId,
    }),
  transaction: (id, transactionId) =>
    pageHref("/app/projects/[id]/payments/transactions/[transactionId]", {
      id,
      transactionId,
    }),
  account_transfer: (id, transferId) =>
    pageHref(
      "/app/projects/[id]/payments/transactions/transfers/[transferId]",
      {
        id,
        transferId,
      },
    ),
  petty_cash_voucher: (id, voucherId) =>
    pageHref("/app/projects/[id]/payments/petty-cash/[voucherId]", {
      id,
      voucherId,
    }),
  other_expense: (id, expenseId) =>
    pageHref("/app/projects/[id]/payments/other-expenses/[expenseId]", {
      id,
      expenseId,
    }),
  inquiry: (id, inquiryId) =>
    pageHref("/app/projects/[id]/inquiries/list/[inquiryId]", {
      id,
      inquiryId,
    }),
};

/** A record's own page; null when it has none or no longer exists. */
export function feedRecordHref(record: FeedRecord): AppHref | null {
  if (!record.canOpen) return null;
  if (record.projectId != null) {
    const page = PROJECT_PAGES[record.kind];
    if (page != null) return page(record.projectId, record.id);
  }
  return COMPANY_PAGES[record.kind]?.(record.id) ?? null;
}
