import type { LogFields } from "@repo/logging";

import type { AnalyticsEvent } from "./events";
import { ROUTE_EVENTS } from "./route-events";

/** Why a plan refused a request, by the code it answered with. */
const PLAN_REFUSALS: Readonly<Record<string, "limit" | "expired">> = {
  PLAN_LIMIT_EXCEEDED: "limit",
  PLAN_EXPIRED: "expired",
};

function text(fields: LogFields, key: string): string | null {
  const value = fields[key];
  return typeof value === "string" ? value : null;
}

/** The new User, whom no Session named when the request started. */
function signUp(fields: LogFields): AnalyticsEvent | null {
  const userId = text(fields, "signedUpUserId");
  return userId == null
    ? null
    : { name: "user_signed_up", userId, company: null, properties: {} };
}

/**
 * The order this request settled, for the User who placed it: Razorpay's
 * webhook has no caller, so the order says whether to count it.
 */
function subscriptionPaid(fields: LogFields): AnalyticsEvent | null {
  const userId = text(fields, "paidOrderBy");
  const companyId = text(fields, "paidOrderWorkspaceId");
  if (userId == null || companyId == null) return null;
  if (fields["paidOrderNotCounted"] === true) return null;
  return {
    name: "subscription_paid",
    userId,
    // Only the Owner can check out.
    company: { id: companyId, role: "owner" },
    properties: {},
  };
}

function callersEvent(
  fields: LogFields,
  status: number,
): AnalyticsEvent | null {
  const userId = text(fields, "callerUserId");
  if (userId == null || fields["method"] !== "POST") return null;
  // White Board staff signed in as the customer, and Users who opted out.
  if (
    fields["callerImpersonated"] === true ||
    fields["callerUsageDataOff"] === true
  )
    return null;
  const callersCompany = text(fields, "callerWorkspaceId");
  const company =
    callersCompany == null
      ? null
      : { id: callersCompany, role: text(fields, "callerRole") };

  const refusal = PLAN_REFUSALS[text(fields, "failureCode") ?? ""];
  if (refusal !== undefined && status >= 400)
    return {
      name: "plan_limit_hit",
      userId,
      company,
      properties: { reason: refusal },
    };

  const route = ROUTE_EVENTS[text(fields, "route") ?? ""];
  if (!route?.statuses.includes(status)) return null;
  const properties =
    route.properties === undefined ? {} : route.properties(fields);
  if (properties == null) return null;
  if (route.joins === undefined)
    return { name: route.name, userId, company, properties };
  const joined = text(fields, "joinedWorkspaceId");
  return {
    name: route.name,
    userId,
    company: joined == null ? null : { id: joined, role: route.joins },
    properties,
  };
}

/**
 * What a finished `HttpRequest` line counts as (ADR CM-0081 §3). The line's
 * own `outcome` is not used: it calls a 4xx refusal `succeeded`.
 */
export function eventsOfRequest(fields: LogFields): AnalyticsEvent[] {
  const status = fields["statusCode"];
  if (typeof status !== "number") return [];
  const succeeded = status >= 200 && status < 300;
  return [
    callersEvent(fields, status),
    succeeded ? signUp(fields) : null,
    // The order is paid whatever this request went on to answer.
    subscriptionPaid(fields),
  ].filter((event) => event != null);
}
