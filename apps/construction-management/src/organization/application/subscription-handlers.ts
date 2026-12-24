import { currentLogLine, logError, logWarning } from "@repo/logging";

import { DomainError, notFound } from "@/src/shared-kernel/domain-error";
import { newId } from "@/src/shared-kernel/ids";
import { PLAN_GRANTS, type PlanGrant } from "@/src/shared-kernel/plan";

import {
  quoteCheckout,
  type CheckoutChoice,
  type Quote,
} from "../domain/checkout";
import type { PlanCatalogue } from "../domain/plan";
import { Subscription, type PlanStatus } from "../domain/subscription";
import {
  billingAddress,
  paidOrderTerms,
  type BillingAddress,
  type Seller,
  type SubscriptionOrder,
} from "../domain/subscription-order";
import { usageBars, type UsageBar } from "../domain/usage";
import type {
  InvoiceListParams,
  PaymentGateway,
  SettleResult,
  SubscriptionRepository,
  UsageDataChoice,
  UsageReader,
  WebhookVerifier,
} from "./subscription-ports";

/**
 * "Your Subscription" (CM-116). `plan` is null before the Company's first
 * plan (status `none`, nothing limited); `owner` is null for a Member: no
 * amounts.
 */
export type SubscriptionOverview = {
  status: PlanStatus;
  plan: {
    code: string;
    name: string;
    startsAt: Date;
    endsAt: Date;
    daysLeft: number;
    autoRenew: boolean;
  } | null;
  usage: UsageBar[];
  addOns: { grant: PlanGrant; name: string; quantity: number }[];
  canManage: boolean;
  owner: {
    /** What an upgrade today would credit as the Last Plan Discount. */
    unusedValue: number;
    lastBillingAddress: BillingAddress | null;
    paymentsConfigured: boolean;
  } | null;
};

export type BillingAddressInput = {
  name: string;
  address: string;
  stateCode: string;
  gstin?: string | null;
};

export type CheckoutStarted = {
  order: SubscriptionOrder;
  gateway: { keyId: string; orderId: string; amount: number; currency: string };
};

export class PaymentsNotConfiguredError extends Error {
  constructor() {
    super("Payments are not configured.");
    this.name = "PaymentsNotConfiguredError";
  }
}

type WebhookEvent = {
  event?: unknown;
  payload?: {
    payment?: {
      entity?: { id?: unknown; order_id?: unknown; amount?: unknown };
    };
    order?: { entity?: { id?: unknown } };
  };
};

const text = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;

/**
 * Plans, the Subscription read model, checkout and payment (CM-116,
 * CM-117). Routes check the Owner before checkout; the webhook carries no
 * Session and is trusted only through its signature.
 */
export class SubscriptionHandlers {
  constructor(
    private readonly subscriptions: SubscriptionRepository,
    private readonly usage: UsageReader,
    readonly catalogue: PlanCatalogue,
    private readonly gateway: PaymentGateway | null,
    private readonly webhookVerifier: WebhookVerifier,
    private readonly seller: Seller,
    private readonly sharesUsageData: UsageDataChoice,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  get paymentsConfigured(): boolean {
    return this.gateway != null;
  }

  async overview(
    workspaceId: string,
    viewer: { isOwner: boolean },
  ): Promise<SubscriptionOverview> {
    const now = this.clock();
    const subscription = await this.subscriptions.find(workspaceId);
    const usage = await this.usage.snapshot(workspaceId);
    const owner = viewer.isOwner
      ? {
          unusedValue: subscription?.unusedValue(now) ?? 0,
          lastBillingAddress:
            await this.subscriptions.lastBillingAddress(workspaceId),
          paymentsConfigured: this.paymentsConfigured,
        }
      : null;
    if (subscription == null)
      return {
        status: "none",
        plan: null,
        usage: usageBars(usage, null),
        addOns: [],
        canManage: viewer.isOwner,
        owner,
      };
    const plan = this.catalogue.plan(subscription.planCode);
    return {
      status: subscription.status(now),
      plan: {
        code: plan.code,
        name: plan.name,
        startsAt: subscription.startsAt,
        endsAt: subscription.endsAt,
        daysLeft: subscription.daysLeft(now),
        autoRenew: subscription.autoRenew,
      },
      usage: usageBars(usage, subscription.limits(this.catalogue)),
      addOns: PLAN_GRANTS.flatMap((grant) => {
        const quantity = subscription.addOns[grant] ?? 0;
        const addOn = this.catalogue.addOn(grant);
        return quantity > 0 && addOn != null
          ? [{ grant, name: addOn.name, quantity }]
          : [];
      }),
      canManage: viewer.isOwner,
      owner,
    };
  }

  async quote(input: {
    workspaceId: string;
    choice: CheckoutChoice;
    stateCode: string;
  }): Promise<Quote> {
    return quoteCheckout({
      catalogue: this.catalogue,
      subscription: await this.subscriptions.find(input.workspaceId),
      choice: input.choice,
      buyerStateCode: input.stateCode,
      sellerStateCode: this.seller.stateCode,
      now: this.clock(),
    });
  }

  /** Prices the choice, opens a gateway order and stores the order (`created`). */
  async checkout(input: {
    workspaceId: string;
    by: string;
    byStaff: boolean;
    choice: CheckoutChoice;
    billing: BillingAddressInput;
  }): Promise<CheckoutStarted> {
    if (this.gateway == null) throw new PaymentsNotConfiguredError();
    const now = this.clock();
    const billing = billingAddress(input.billing);
    const quote = await this.quote({
      workspaceId: input.workspaceId,
      choice: input.choice,
      stateCode: billing.stateCode,
    });
    const id = newId(now.getTime());
    const gatewayOrder = await this.gateway.createOrder(quote.total, id, {
      workspaceId: input.workspaceId,
      orderId: id,
      kind: quote.kind,
      plan: quote.planCode,
    });
    if (gatewayOrder.amount !== quote.total)
      throw new Error("The payment gateway changed the order amount.");
    const order: SubscriptionOrder = {
      id,
      workspaceId: input.workspaceId,
      quote,
      billing,
      seller: this.seller,
      gateway: "razorpay",
      gatewayOrderId: gatewayOrder.id,
      gatewayPaymentId: null,
      status: "created",
      invoiceNumber: null,
      createdBy: input.by,
      placedByStaff: input.byStaff,
      createdAt: now,
      paidAt: null,
      failedAt: null,
    };
    await this.subscriptions.createOrder(order, {
      workspaceId: input.workspaceId,
      actorUserId: input.by,
      action: "subscription.order_created",
      entityType: "subscription_order",
      entityId: id,
      after: {
        kind: quote.kind,
        planCode: quote.planCode,
        months: quote.months,
        addOns: quote.addOns,
        total: quote.total,
        gatewayOrderId: gatewayOrder.id,
      },
      occurredAt: now,
    });
    return {
      order,
      gateway: {
        keyId: this.gateway.keyId,
        orderId: gatewayOrder.id,
        amount: gatewayOrder.amount,
        currency: gatewayOrder.currency,
      },
    };
  }

  private async settle(
    placed: SubscriptionOrder,
    gatewayPaymentId: string,
  ): Promise<SettleResult> {
    const paidAt = this.clock();
    const result = await this.subscriptions.settle({
      gatewayOrderId: placed.gatewayOrderId,
      gatewayPaymentId,
      paidAt,
      apply: (order, current) =>
        current == null
          ? Subscription.started({
              id: newId(paidAt.getTime()),
              workspaceId: order.workspaceId,
              terms: paidOrderTerms(order),
              paidAt,
            })
          : current.afterPayment(paidOrderTerms(order), paidAt),
    });
    if (result === "paid") await this.notePaid(placed);
    return result;
  }

  /**
   * Who paid, for `subscription_paid` (ADR CM-0081 §3): the webhook has no
   * caller, so the order and its User's choice say whether to count it. The
   * payment stands whatever happens here.
   */
  private async notePaid(order: SubscriptionOrder): Promise<void> {
    let counted = false;
    try {
      counted =
        !order.placedByStaff && (await this.sharesUsageData(order.createdBy));
    } catch (error) {
      logError("Could not read who shares usage data", error);
    }
    currentLogLine()
      ?.setId("paidOrderId", order.id)
      .setId("paidOrderBy", order.createdBy)
      .setId("paidOrderWorkspaceId", order.workspaceId)
      .set("paidOrderNotCounted", !counted);
  }

  /**
   * Checkout's success callback (immediate feedback). The signature proves
   * the payment, so the order is settled here too; the webhook settles it
   * otherwise, and whichever comes second changes nothing.
   */
  async verify(input: {
    workspaceId: string;
    gatewayOrderId: string;
    gatewayPaymentId: string;
    signature: string;
  }): Promise<SubscriptionOrder> {
    const order = await this.subscriptions.findOrderByGatewayId(
      input.gatewayOrderId,
    );
    if (order?.workspaceId !== input.workspaceId)
      throw notFound("ORDER_NOT_FOUND", "This order was not found.");
    const signed = this.gateway?.verifyPaymentSignature({
      orderId: input.gatewayOrderId,
      paymentId: input.gatewayPaymentId,
      signature: input.signature,
    });
    if (signed !== true)
      throw new DomainError(
        "PAYMENT_SIGNATURE_INVALID",
        "We could not confirm this payment. If money was taken, it will be confirmed shortly.",
      );
    await this.settle(order, input.gatewayPaymentId);
    const settled = await this.subscriptions.findOrderByGatewayId(
      input.gatewayOrderId,
    );
    return settled ?? order;
  }

  /**
   * Razorpay webhook: `payment.captured` and `order.paid` settle the order
   * (idempotently), `payment.failed` marks it failed. Returns false when
   * the signature is wrong; other events are acknowledged and ignored.
   */
  async webhook(input: {
    rawBody: string;
    signature: string | null;
  }): Promise<{ verified: boolean; result: string }> {
    if (!this.webhookVerifier.verify(input.rawBody, input.signature))
      return { verified: false, result: "rejected" };
    let event: WebhookEvent;
    try {
      event = JSON.parse(input.rawBody) as WebhookEvent;
    } catch (error) {
      logWarning("A signed Razorpay webhook was not JSON", error);
      return { verified: true, result: "ignored" };
    }
    const payment = event.payload?.payment?.entity;
    const gatewayOrderId =
      text(payment?.order_id) ?? text(event.payload?.order?.entity?.id);
    const paymentId = text(payment?.id);
    if (gatewayOrderId == null) return { verified: true, result: "ignored" };
    currentLogLine()
      ?.setId("webhookEvent", text(event.event))
      .setId("gatewayOrderId", gatewayOrderId)
      .setId("gatewayPaymentId", paymentId);
    switch (event.event) {
      case "payment.captured":
      case "order.paid": {
        if (paymentId == null) return { verified: true, result: "ignored" };
        const order =
          await this.subscriptions.findOrderByGatewayId(gatewayOrderId);
        if (order == null) return { verified: true, result: "not_found" };
        if (
          typeof payment?.amount === "number" &&
          payment.amount !== order.quote.total
        )
          return { verified: true, result: "amount_mismatch" };
        return {
          verified: true,
          result: await this.settle(order, paymentId),
        };
      }
      case "payment.failed":
        await this.subscriptions.markFailed(gatewayOrderId, this.clock());
        return { verified: true, result: "failed" };
      default:
        return { verified: true, result: "ignored" };
    }
  }

  invoices(params: InvoiceListParams) {
    return this.subscriptions.listInvoices(params);
  }

  async invoice(workspaceId: string, id: string): Promise<SubscriptionOrder> {
    const order = await this.subscriptions.findInvoice(workspaceId, id);
    if (order == null)
      throw notFound("INVOICE_NOT_FOUND", "This invoice was not found.");
    return order;
  }
}
