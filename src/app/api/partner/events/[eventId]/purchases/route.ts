import { NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import { requirePartnerApiKey } from "@/modules/partner-api/partner-api.service";
import { purchaseTicket } from "@/modules/tickets/purchase.service";
import { partnerPurchaseInputSchema } from "@/modules/partner-api/validation";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

export async function POST(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    await requirePartnerApiKey(request.headers.get("X-Api-Key"));

    const mediaType = request.headers.get("content-type")
      ?.split(";", 1)[0]
      ?.trim()
      .toLowerCase();
    if (mediaType !== "application/json") {
      throw new DomainError("unsupported_media_type", 415);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError("invalid_request", 422);
    }
    const parsed = partnerPurchaseInputSchema.safeParse(body);
    if (!parsed.success) throw new DomainError("invalid_request", 422);

    const { eventId } = await context.params;
    const accepted = await purchaseTicket({
      eventId,
      purchaser: { participantEmail: parsed.data.buyerEmail },
      cardNumber: parsed.data.cardNumber,
    });
    return NextResponse.json({
      ticketId: accepted.ticketId,
      code: accepted.ticketCode,
      status: accepted.status,
    }, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
