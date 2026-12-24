import type { LogRecord } from "@repo/logging";
import { describe, expect, it, vi } from "vitest";

import type { AnalyticsEvent } from "./events";
import { observeWith } from "./observe-requests";

const TASK_CREATED: LogRecord = {
  level: "info",
  message: "",
  fields: {
    method: "POST",
    route: "/api/construction/tracking/tasks",
    statusCode: 201,
    callerUserId: "user-1",
    callerWorkspaceId: "company-1",
    callerRole: "owner",
  },
};

function observer(send: (event: AnalyticsEvent) => Promise<void>) {
  const waits: Promise<unknown>[] = [];
  const observe = observeWith({
    send,
    waitUntil: (work) => {
      waits.push(work);
    },
  });
  return { observe, waits };
}

describe("observeWith", () => {
  it("holds the function from the start of a write until its event is sent", async () => {
    let sent: () => void = () => undefined;
    const send = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          sent = resolve;
        }),
    );
    const { observe, waits } = observer(send);
    const finish = observe({ method: "POST" });
    expect(waits).toHaveLength(1);

    let released = false;
    void waits[0]?.then(() => {
      released = true;
    });
    finish?.(TASK_CREATED);
    expect(send).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: "task_created" }),
    );
    await Promise.resolve();
    expect(released).toBe(false);
    sent();
    await waits[0];
  });

  it("lets go when there is nothing to send, or sending fails", async () => {
    const { observe, waits } = observer(() =>
      Promise.reject(new Error("PostHog is down")),
    );
    observe({ method: "POST" })?.(undefined);
    observe({ method: "POST" })?.(TASK_CREATED);
    await expect(Promise.all(waits)).resolves.toHaveLength(2);
  });

  it("does not hold a read", () => {
    const { observe, waits } = observer(() => Promise.resolve());
    expect(observe({ method: "GET" })).toBeUndefined();
    expect(waits).toEqual([]);
  });
});
