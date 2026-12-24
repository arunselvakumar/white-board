import { prisma } from "@repo/construction-db";
import { logError } from "@repo/logging";

import { newId } from "@/src/shared-kernel/ids";
import {
  enqueueJob,
  type QueueHandler,
  type QueueJob,
  type QueueWriter,
} from "@/src/shared-kernel/queue";

import {
  deletePerson,
  postHogAdmin,
  requestCompanyEventsDeletion,
  type PostHogAdmin,
} from "./posthog";

/** Deleting what PostHog holds (ADR CM-0081 §8). */
export const DELETE_USER_ANALYTICS_JOB = "analytics.delete_user";
export const DELETE_COMPANY_ANALYTICS_JOB = "analytics.delete_company";

const HOUR_MS = 60 * 60 * 1000;
/** PostHog deletes only what it already has, so let the last events arrive. */
const DELAY_MS = HOUR_MS;
/** A job out of attempts is queued again: a deletion is never dropped. */
const TRY_AGAIN_MS = 24 * HOUR_MS;

type UserPayload = { userId: string };
type CompanyPayload = { companyId: string; submissionId: string };

/**
 * `workspaceId` stays null: the purge deletes every row of the Company, its
 * queued jobs included.
 */
function enqueue(
  db: QueueWriter,
  type: string,
  payload: UserPayload | CompanyPayload,
  delayMs: number,
): Promise<string> {
  const subject = "userId" in payload ? payload.userId : payload.companyId;
  const now = new Date();
  return enqueueJob(
    db,
    {
      type,
      workspaceId: null,
      payload,
      dedupeKey: `${type}:${subject}`,
      runAfter: new Date(now.getTime() + delayMs),
    },
    now,
  );
}

/** Nothing is queued where PostHog was never set up. */
export async function queueUserAnalyticsDeletion(
  db: QueueWriter,
  userId: string,
): Promise<void> {
  if (postHogAdmin() == null) return;
  await enqueue(db, DELETE_USER_ANALYTICS_JOB, { userId }, DELAY_MS);
}

export async function queueCompanyAnalyticsDeletion(
  db: QueueWriter,
  companyId: string,
): Promise<void> {
  if (postHogAdmin() == null) return;
  await enqueue(
    db,
    DELETE_COMPANY_ANALYTICS_JOB,
    { companyId, submissionId: newId() },
    DELAY_MS,
  );
}

function admin(): PostHogAdmin {
  const found = postHogAdmin();
  if (found == null)
    throw new Error(
      "POSTHOG_PROJECT_ID and POSTHOG_PERSONAL_API_KEY are needed.",
    );
  return found;
}

/** `run` gets the payload `enqueue` stored for this type of job. */
function handler(
  type: string,
  run: (payload: QueueJob["payload"], signal: AbortSignal) => Promise<void>,
): QueueHandler {
  return {
    type,
    timeLimitMs: 30_000,
    run: (job, signal) => run(job.payload, signal),
    async onGiveUp(job: QueueJob, error: string) {
      logError(
        "PostHog did not take a deletion; it is tried again tomorrow",
        new Error(error),
        { jobId: job.id },
      );
      await enqueue(
        prisma,
        type,
        job.payload as UserPayload | CompanyPayload,
        TRY_AGAIN_MS,
      );
    },
  };
}

export function analyticsDeletionHandlers(): QueueHandler[] {
  return [
    handler(DELETE_USER_ANALYTICS_JOB, (payload, signal) =>
      deletePerson(admin(), (payload as UserPayload).userId, signal),
    ),
    handler(DELETE_COMPANY_ANALYTICS_JOB, (payload, signal) =>
      requestCompanyEventsDeletion(admin(), payload as CompanyPayload, signal),
    ),
  ];
}
