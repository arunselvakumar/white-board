import { z } from "zod";

const Text = (max: number) => z.string().max(max);

/** One browser error. Everything in it is untrusted. */
export const ClientErrorModel = z.object({
  kind: z.enum([
    "uncaught",
    "unhandledRejection",
    "render",
    "request",
    "query",
    "handled",
  ]),
  /** The page's path, ids taken out. */
  page: Text(300),
  type: Text(100),
  code: Text(100).optional(),
  message: Text(1100).optional(),
  stack: Text(6000).optional(),
  digest: Text(100).optional(),
  /** Where the code caught it: an error boundary or an action. */
  source: Text(100).optional(),
  method: Text(10).optional(),
  requestPath: Text(300).optional(),
  statusCode: z.number().int().min(0).max(999).optional(),
  /** Vercel's id for the failed request, which finds its server line. */
  requestId: Text(200).optional(),
});

export const ClientErrorsModel = z.object({
  errors: z.array(ClientErrorModel).min(1).max(20),
});

export type ClientError = z.infer<typeof ClientErrorModel>;
