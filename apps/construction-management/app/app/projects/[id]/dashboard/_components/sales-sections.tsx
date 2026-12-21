"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlarmClock,
  CircleCheck,
  CircleX,
  Inbox,
  Percent,
  UserRoundSearch,
} from "lucide-react";
import { UserListIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useState } from "react";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { EmptyState } from "@repo/ui/components/empty-state";

import type { Duration } from "@/lib/dashboard-duration";
import {
  inquiryDashboardQuery,
  type InquiryDashboardSection,
} from "@/src/queries/sales-dashboard";
import {
  CALL_ACTIVITY_PERIOD_LABELS,
  CALL_ACTIVITY_PERIODS,
  type CallActivityPeriod,
} from "@/src/sales/application/sales-dashboard";
import { FOLLOW_UP_ACTIVITY_LABELS } from "@/src/sales/domain/sales-terms";

import { Fact, Section, denied } from "./dashboard-parts";
import { SectionSkeleton } from "./dashboard-skeletons";
import { CountBars } from "./tracking-charts";
import { pageHref } from "@/lib/page-href";

/** "1 inquiry", "3 inquiries". */
function count(n: number, one: string, many: string): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

function rateText(rate: number | null): string {
  return rate == null ? "—" : `${rate.toFixed(1)}%`;
}

export function InquirySectionBody({
  inquiry,
  period,
  onPeriod,
}: {
  inquiry: InquiryDashboardSection;
  period: CallActivityPeriod;
  onPeriod: (period: CallActivityPeriod) => void;
}) {
  return (
    <div className="min-w-0 space-y-6">
      <dl
        aria-label="Inquiry figures"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
      >
        <Fact label="Total" icon={Inbox}>
          {inquiry.total}
        </Fact>
        <Fact label="Open" icon={UserRoundSearch}>
          {inquiry.open}
        </Fact>
        <Fact label="Converted" icon={CircleCheck}>
          {inquiry.converted}
        </Fact>
        <Fact label="Lost" icon={CircleX}>
          {inquiry.lost}
        </Fact>
        <Fact label="Conv. Rate" icon={Percent}>
          {rateText(inquiry.conversionRate)}
        </Fact>
        <Fact label="Overdue" icon={AlarmClock}>
          {inquiry.overdue}
        </Fact>
      </dl>
      <p className="text-muted-foreground -mt-3 text-xs">
        Total, Converted, Lost and Conv. Rate are by Inquiry Date in the
        duration; Open and Overdue are as of now.
      </p>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <CountBars
          title="Funnel"
          empty="No open inquiries."
          items={inquiry.funnel.map((stage) => ({
            key: stage.stageId,
            label: stage.name,
            count: stage.count,
          }))}
        />
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">Call Activity</h3>
            <ToggleGroup
              aria-label="Call Activity period"
              variant="outline"
              size="sm"
              className="flex-wrap"
              value={[period]}
              onValueChange={(value: string[]) => {
                const next = CALL_ACTIVITY_PERIODS.find(
                  (item) => item === value[0],
                );
                if (next != null) onPeriod(next);
              }}
            >
              {CALL_ACTIVITY_PERIODS.map((item) => (
                <ToggleGroupItem key={item} value={item}>
                  {CALL_ACTIVITY_PERIOD_LABELS[item]}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <dl className="grid grid-cols-2 gap-2">
            <Fact label="Calls">{inquiry.callActivity.calls}</Fact>
            <Fact label="All activities">{inquiry.callActivity.all}</Fact>
          </dl>
          <ul
            aria-label="Follow-ups by activity"
            className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs"
          >
            {inquiry.callActivity.byActivity.map((item) => (
              <li key={item.activity}>
                {FOLLOW_UP_ACTIVITY_LABELS[item.activity]}{" "}
                <span className="text-foreground tabular-nums">
                  {item.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold">Lead source performance</h3>
          {inquiry.leadSources.length === 0 ? (
            <EmptyState
              icon={UserListIcon}
              tone="violet"
              size="sm"
              title="No inquiries in this duration."
            />
          ) : (
            <ul
              aria-label="Lead source performance"
              className="bg-card divide-y rounded-lg border text-sm"
            >
              {inquiry.leadSources.map((source) => (
                <li
                  key={source.leadSourceId ?? "none"}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2"
                >
                  <span className="min-w-0 truncate font-medium">
                    {source.name}
                  </span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {source.total} total · {source.converted} converted ·{" "}
                    {rateText(source.rate)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 space-y-2">
          <h3 className="text-sm font-semibold">Sales team performance</h3>
          {inquiry.team.length === 0 ? (
            <EmptyState
              icon={UsersThreeIcon}
              tone="violet"
              size="sm"
              title="No inquiries or follow-ups in this duration."
            />
          ) : (
            <ul
              aria-label="Sales team performance"
              className="bg-card divide-y rounded-lg border text-sm"
            >
              {inquiry.team.map((member) => (
                <li
                  key={member.memberId ?? "none"}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-3 py-2"
                >
                  <span className="min-w-0 truncate font-medium">
                    {member.name}
                  </span>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {count(member.inquiries, "inquiry", "inquiries")} ·{" "}
                    {count(member.followUps, "follow-up", "follow-ups")} ·{" "}
                    {count(member.conversions, "conversion", "conversions")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Inquiry (ADR CM-0022 §11): Total, Open, Converted, Lost, Conv. Rate and
 * Overdue; the funnel; lead source and sales team performance; Call
 * Activity with its own period. Needs Inquiry Read; without View all it
 * counts the viewer's own, assigned and Lead Owner inquiries.
 */
export function InquirySection({
  projectId,
  duration,
}: {
  projectId: string;
  duration: Duration;
}) {
  const [period, setPeriod] = useState<CallActivityPeriod>("today");
  // Keep the section on screen while another Call Activity period loads,
  // so the period buttons keep focus.
  const { data, isPending, error } = useQuery({
    ...inquiryDashboardQuery(projectId, duration, period),
    placeholderData: keepPreviousData,
  });
  return (
    <Section
      id="dashboard-inquiry"
      title="Inquiry"
      aside={
        <Link
          href={pageHref("/app/projects/[id]/inquiries", { id: projectId })}
          className="text-primary text-sm font-medium underline-offset-4 hover:underline"
        >
          Inquiries
        </Link>
      }
    >
      {isPending ? (
        <SectionSkeleton
          label="Loading Inquiries"
          className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6"
          chart
          facts={[
            { label: "Total", icon: Inbox },
            { label: "Open", icon: UserRoundSearch },
            { label: "Converted", icon: CircleCheck },
            { label: "Lost", icon: CircleX },
            { label: "Conv. Rate", icon: Percent },
            { label: "Overdue", icon: AlarmClock },
          ]}
        />
      ) : error != null ? (
        <p className="text-muted-foreground text-sm">
          {denied(error)
            ? "Inquiries need the Dashboard permission on this Project."
            : "Inquiries could not be loaded."}
        </p>
      ) : data.inquiry == null ? (
        <p className="text-muted-foreground text-sm">
          Inquiries need the Inquiry permission on this Project.
        </p>
      ) : (
        <InquirySectionBody
          inquiry={data.inquiry}
          period={period}
          onPeriod={setPeriod}
        />
      )}
    </Section>
  );
}
