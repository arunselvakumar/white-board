import { currentLogLine } from "@repo/logging";
import type { StatusCodes } from "http-status-codes";

export type ApiErrorBody = {
  code: string;
  message: string;
  details?: unknown;
};

export function jsonError(
  status: StatusCodes,
  code: string,
  message: string,
  details?: unknown,
): Response {
  // The message can name a person, so only the code is logged.
  currentLogLine()?.setId("failureCode", code);
  const body: ApiErrorBody = { code, message };
  if (details !== undefined) {
    body.details = details;
  }
  return Response.json(body, { status });
}
