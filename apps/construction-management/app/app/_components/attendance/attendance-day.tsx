"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@repo/ui/components/button";
import { Input } from "@repo/ui/components/input";
import { Label } from "@repo/ui/components/label";

/** Today on this device, `YYYY-MM-DD`. */
export function localToday(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function shiftDate(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/**
 * The day a marking sheet shows: a date up to today, the days beside it,
 * and what the last save did.
 */
export function AttendanceDayPicker({
  id,
  date,
  onChange,
  message,
}: {
  id: string;
  date: string;
  onChange: (date: string) => void;
  message: string | undefined;
}) {
  const today = localToday();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="space-y-1.5">
        <Label htmlFor={id}>Date</Label>
        <Input
          id={id}
          type="date"
          className="h-10 w-44"
          value={date}
          max={today}
          onChange={(event) => {
            if (event.target.value.length > 0) onChange(event.target.value);
          }}
        />
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-10"
        aria-label="Previous day"
        onClick={() => {
          onChange(shiftDate(date, -1));
        }}
      >
        <ChevronLeft />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-10"
        aria-label="Next day"
        disabled={date >= today}
        onClick={() => {
          onChange(shiftDate(date, 1));
        }}
      >
        <ChevronRight />
      </Button>
      {message == null ? null : (
        <p
          role="status"
          className="text-sm font-medium text-emerald-700 dark:text-emerald-400"
        >
          {message}
        </p>
      )}
    </div>
  );
}
