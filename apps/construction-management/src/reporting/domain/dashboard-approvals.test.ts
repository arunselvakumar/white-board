import { describe, expect, it } from "vitest";

import {
  materialApprovals,
  noApprovals,
  paymentApprovals,
  type ApprovalCounts,
  type ApprovalModule,
} from "./dashboard-approvals";

function counts(values: Partial<ApprovalCounts>): ApprovalCounts {
  return { ...noApprovals(), ...values };
}

const everything = () => true;
const only =
  (...modules: ApprovalModule[]) =>
  (module: ApprovalModule) =>
    modules.includes(module);

describe("approval tiles (CM-902)", () => {
  const pending = counts({
    purchase_requests: 3,
    purchase_orders: 1,
    material_transfers: 2,
    worksheets: 4,
    equipment_usage_sheets: 5,
    transactions: 2,
    account_transfers: 1,
    petty_cash_vouchers: 3,
    other_expenses: 1,
    invoice_settlements: 1,
  });

  it("Material Approvals: PRs, POs and transfers, null without Approve", () => {
    expect(materialApprovals(pending, everything)).toEqual({
      purchaseRequests: 3,
      purchaseOrders: 1,
      transfers: 2,
      total: 6,
    });
    expect(materialApprovals(pending, only("purchase_orders"))).toEqual({
      purchaseRequests: null,
      purchaseOrders: 1,
      transfers: null,
      total: 1,
    });
  });

  it("Payment Approvals: transfers follow Transactions' Approve", () => {
    expect(paymentApprovals(pending, everything)).toEqual({
      transactions: 2,
      transfers: 1,
      vouchers: 3,
      otherExpenses: 1,
      settlements: 1,
      total: 8,
    });
    expect(
      paymentApprovals(pending, only("transactions", "account_transfers")),
    ).toMatchObject({ vouchers: null, settlements: null, total: 3 });
  });
});
