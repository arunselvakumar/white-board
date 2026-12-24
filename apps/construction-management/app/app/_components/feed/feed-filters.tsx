"use client";

import { Building2, CalendarDays, ListFilter, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@repo/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";

import {
  ActivityDateRange,
  ActivityFilterSelect,
} from "@/app/app/_components/activity/activity-filters";

import { shortDay } from "./feed-time";

type Range = { from: string | null; to: string | null };

type Choice<Value extends string> = {
  label: string;
  value: Value;
  /** The one that filters nothing. */
  all: Value;
  items: readonly { value: Value; label: string }[];
  onChange: (value: Value) => void;
};

function rangeWords({ from, to }: Range, timeZone: string): string {
  if (from == null && to == null) return "Any date";
  if (from === to && from != null) return shortDay(from, timeZone);
  if (to == null) return `From ${shortDay(from ?? "", timeZone)}`;
  if (from == null) return `Until ${shortDay(to, timeZone)}`;
  return `${shortDay(from, timeZone)} to ${shortDay(to, timeZone)}`;
}

function DateFields({
  range,
  onRange,
}: {
  range: Range;
  onRange: (range: Range) => void;
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <ActivityDateRange from={range.from} to={range.to} onChange={onRange} />
      </div>
      {range.from == null && range.to == null ? null : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => {
            onRange({ from: null, to: null });
          }}
        >
          Any date
        </Button>
      )}
    </>
  );
}

/**
 * A feed's Project or Who, and its dates: two buttons beside the title, one
 * on a phone.
 */
export function FeedFilters<Value extends string>({
  choice,
  icon: Icon,
  range,
  onRange,
  timeZone,
}: {
  choice: Choice<Value>;
  icon: LucideIcon;
  range: Range;
  onRange: (range: Range) => void;
  timeZone: string;
}) {
  const filtered =
    choice.value !== choice.all || range.from != null || range.to != null;
  return (
    <>
      <div className="hidden items-center gap-2 sm:flex">
        <Select
          items={choice.items}
          value={choice.value}
          onValueChange={(next) => {
            if (next != null) choice.onChange(next);
          }}
        >
          <SelectTrigger
            aria-label={choice.label}
            size="lg"
            className="max-w-56"
          >
            <Icon aria-hidden="true" className="text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent aria-label={choice.label}>
            {choice.items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                className="px-3 text-sm"
              />
            }
          >
            <CalendarDays aria-hidden="true" />
            {rangeWords(range, timeZone)}
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 p-4" aria-label="Dates">
            <DateFields range={range} onRange={onRange} />
          </PopoverContent>
        </Popover>
      </div>
      <div className="sm:hidden">
        <Popover>
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={filtered ? "Filter, on" : "Filter"}
                className="relative"
              />
            }
          >
            <ListFilter aria-hidden="true" />
            {filtered ? (
              <span
                aria-hidden="true"
                className="bg-primary absolute top-2 right-2 size-2 rounded-full"
              />
            ) : null}
          </PopoverTrigger>
          <PopoverContent
            align="end"
            className="w-[min(20rem,calc(100vw-2rem))] gap-4 p-4"
            aria-label="Filter"
          >
            <ActivityFilterSelect
              label={choice.label}
              value={choice.value}
              items={choice.items}
              onChange={choice.onChange}
            />
            <DateFields range={range} onRange={onRange} />
          </PopoverContent>
        </Popover>
      </div>
    </>
  );
}

export const PROJECT_ICON = Building2;
export const WHO_ICON = Users;

/** What a feed shows, one at a time; a row that scrolls on a phone. */
export function FeedTypes<Type extends string>({
  types,
  value,
  onChange,
}: {
  types: readonly { value: Type; label: string }[];
  value: Type;
  onChange: (value: Type) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Type"
      className="-mx-6 flex [scrollbar-width:none] gap-2 overflow-x-auto px-6 py-1 sm:flex-wrap [&::-webkit-scrollbar]:hidden"
    >
      {types.map((type) => (
        <Button
          key={type.value}
          type="button"
          variant={type.value === value ? "default" : "outline"}
          aria-pressed={type.value === value}
          className="shrink-0 rounded-full px-4 text-sm"
          onClick={() => {
            onChange(type.value);
          }}
        >
          {type.label}
        </Button>
      ))}
    </div>
  );
}
