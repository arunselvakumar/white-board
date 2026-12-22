import { currentLogLine, logFailure } from "@repo/logging";

import { createClassService } from "@/src/training-institute/infrastructure/create-class-service";
import {
  parseRealtimeKitEvent,
  verifyRealtimeKitWebhook,
} from "@/src/training-institute/infrastructure/realtimekit-webhook";

export const runtime = "nodejs";

/** The code is for our logs; RealtimeKit reads only the status. */
function refused(status: number, code: string): Response {
  currentLogLine()?.setId("failureCode", code);
  return new Response(null, { status });
}

export async function POST(request: Request): Promise<Response> {
  const signature = request.headers.get("rtk-signature");
  const expectedWebhookId = process.env["CLOUDFLARE_REALTIMEKIT_WEBHOOK_ID"];
  if (
    !signature ||
    !expectedWebhookId ||
    request.headers.get("rtk-webhook-id") !== expectedWebhookId
  )
    return refused(401, "WEBHOOK_NOT_OURS");
  const body = await request.text();
  try {
    if (!(await verifyRealtimeKitWebhook(body, signature)))
      return refused(401, "WEBHOOK_SIGNATURE_INVALID");
    const event = parseRealtimeKitEvent(JSON.parse(body) as unknown);
    if (event == null) return refused(400, "WEBHOOK_EVENT_UNKNOWN");
    currentLogLine()?.setId("webhookEvent", event.event);
    const service = createClassService();
    if (event.event === "meeting.started" && "meeting" in event)
      await service.meetingStarted(event.meeting.id);
    if (event.event === "meeting.ended" && "meeting" in event)
      await service.meetingEnded(event.meeting.id);
    if (event.event === "recording.statusUpdate" && "recording" in event)
      await service.recordingChanged({
        meetingId: event.recording.meetingId,
        recordingId: event.recording.id,
        status: event.recording.status,
        outputFileName: event.recording.outputFileName,
      });
    return new Response(null, { status: 204 });
  } catch (error) {
    logFailure(error);
    return new Response(null, { status: 503 });
  }
}
