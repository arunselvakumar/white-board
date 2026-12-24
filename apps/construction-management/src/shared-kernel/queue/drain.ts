import { logError, withLogLine, type LogLine } from "@repo/logging";

import {
  queueErrorMessage,
  QueueJobTimedOut,
  retryDelayMs,
  type QueueHandler,
  type QueueJob,
  type QueueStore,
} from "./queue";

type Clock = () => Date;

export type DrainResult = { ran: number; failed: number };

/**
 * Runs due jobs one after another until none is due or the budget is
 * spent (ADR CM-0021 §1). A job is claimed only when its handler's limit
 * fits in what is left of the budget, so a drain never overruns its
 * function's time. A handler past its limit is aborted and counted as a
 * failed attempt.
 */
export function createQueueDrain(deps: {
  store: QueueStore;
  handlers: readonly QueueHandler[];
  clock?: Clock;
}) {
  const clock = deps.clock ?? (() => new Date());
  const byType = new Map(deps.handlers.map((h) => [h.type, h]));

  async function runOne(handler: QueueHandler, job: QueueJob): Promise<void> {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timedOut = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        // Settle the race first: an aborted handler may resolve at once.
        reject(new QueueJobTimedOut(handler.timeLimitMs));
        controller.abort();
      }, handler.timeLimitMs);
    });
    try {
      await Promise.race([handler.run(job, controller.signal), timedOut]);
    } finally {
      clearTimeout(timer);
    }
  }

  /** No attempts are left: given up on, or started over, never half of each. */
  async function outOfAttempts(
    handler: QueueHandler,
    job: QueueJob,
    error: unknown,
    line: LogLine,
  ): Promise<void> {
    const message = queueErrorMessage(error);
    const again = handler.startOverAfterMs;
    line.fail(error).set("willRetry", again !== undefined);
    if (again === undefined) {
      await deps.store.giveUp(job.id, message, clock());
      await handler.onGiveUp?.(job, message);
      return;
    }
    const runAfter = new Date(clock().getTime() + again);
    await deps.store.startOver(job.id, message, runAfter);
    logError("A queue job ran out of attempts and starts over later", error, {
      jobId: job.id,
      jobType: job.type,
    });
  }

  async function fail(
    handler: QueueHandler,
    job: QueueJob,
    error: unknown,
    line: LogLine,
  ): Promise<void> {
    if (job.attempts >= job.maxAttempts) {
      await outOfAttempts(handler, job, error, line);
      return;
    }
    line.fail(error).set("willRetry", true);
    const runAfter = new Date(clock().getTime() + retryDelayMs(job.attempts));
    await deps.store.retry(job.id, queueErrorMessage(error), runAfter);
  }

  async function completeAfterRun(job: QueueJob): Promise<void> {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        await deps.store.complete(job.id, clock());
        return;
      } catch (error) {
        if (attempt === 2)
          logError("A queue job ran but was not marked done", error, {
            jobId: job.id,
          });
      }
    }
  }

  /** Runs one claimed job and records how it went; false when it failed. */
  async function runClaimed(job: QueueJob, line: LogLine): Promise<boolean> {
    line
      .setId("jobType", job.type)
      .setId("jobId", job.id)
      .setId("workspaceId", job.workspaceId)
      .set("attempt", job.attempts)
      .set("maxAttempts", job.maxAttempts)
      .copyIds(job.payload);
    const handler = byType.get(job.type);
    if (handler == null) {
      const reason = "No handler for this job type.";
      line.fail(new Error(reason)).set("willRetry", false);
      await deps.store.giveUp(job.id, reason, clock());
      return true;
    }
    // A crashed run reclaimed after its last attempt.
    if (job.attempts > job.maxAttempts) {
      const stopped = new Error("The job stopped and was not retried.");
      await outOfAttempts(handler, job, stopped, line);
      return false;
    }
    try {
      await runOne(handler, job);
    } catch (error) {
      await fail(handler, job, error, line);
      return false;
    }
    // The work is done: a failure to record that is not a failure of
    // the job, so it is never retried with backoff. Try once more; if
    // the row still cannot be marked, it stays running until its lease
    // passes and is logged here.
    await completeAfterRun(job);
    return true;
  }

  return {
    /**
     * Drains until nothing is due or `budgetMs` is spent. `types` limits
     * the drain to some handlers.
     */
    async drain(options: {
      budgetMs: number;
      types?: readonly string[];
      /** Only these jobs: a test's request drains its own job alone. */
      ids?: readonly string[];
    }): Promise<DrainResult> {
      const deadline = clock().getTime() + options.budgetMs;
      const result: DrainResult = { ran: 0, failed: 0 };
      for (;;) {
        const left = deadline - clock().getTime();
        const fitting = new Map<string, number>();
        for (const handler of deps.handlers) {
          if (options.types != null && !options.types.includes(handler.type))
            continue;
          if (handler.timeLimitMs <= left)
            fitting.set(handler.type, handler.timeLimitMs);
        }
        if (fitting.size === 0) return result;
        const job = await deps.store.claim(fitting, clock(), options.ids);
        if (job == null) return result;
        if (byType.has(job.type)) result.ran += 1;
        const succeeded = await withLogLine("QueueJob", (line) =>
          runClaimed(job, line),
        );
        if (!succeeded) result.failed += 1;
      }
    },
  };
}

export type QueueDrain = ReturnType<typeof createQueueDrain>;
