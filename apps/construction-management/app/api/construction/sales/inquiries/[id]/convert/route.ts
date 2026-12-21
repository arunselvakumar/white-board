import { mapError, parseOrThrow } from "@/app/api/_lib/map-error";
import { isResponse } from "@/app/api/_lib/require-session";
import { inquiryActions } from "@/src/sales/application/inquiry-handlers";

import {
  inquiryHandlers as handlers,
  requireInquiryAccess,
} from "../../handlers";
import {
  ConstructionSalesInquiryParamsModel,
  ConvertConstructionSalesInquiryRequestModel,
  toInquiryDetailResponse,
} from "../../inquiry-models";

export const dynamic = "force-dynamic";

/**
 * Closes an Open inquiry as Converted. Needs Inquiry update (403
 * otherwise); 409 `INQUIRY_NOT_OPEN` / `INQUIRY_CHANGED`.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const { id } = parseOrThrow(
      ConstructionSalesInquiryParamsModel.safeParse(await context.params),
    );
    const session = await requireInquiryAccess(request, id, "update");
    if (isResponse(session)) return session;
    const model = parseOrThrow(
      ConvertConstructionSalesInquiryRequestModel.safeParse(
        await request.json(),
      ),
    );
    await handlers.convert(
      session.access,
      id,
      new Date(model.expectedUpdatedAt),
    );
    const inquiry = await handlers.get(session.access, id);
    return Response.json(
      toInquiryDetailResponse(inquiry, inquiryActions(session.access, inquiry)),
    );
  } catch (error) {
    return mapError(error);
  }
}
