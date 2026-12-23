import { NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import { requirePartnerApiKey } from "@/modules/partner-api/partner-api.service";
import { purchaseTicket } from "@/modules/tickets/purchase.service";
import { purchaseInputSchema } from "@/modules/tickets/validation";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

export async function POST(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    await requirePartnerApiKey(request.headers.get("X-Api-Key"));

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError("invalid_request", 422);
    }
    const parsed = purchaseInputSchema.safeParse(body);
    if (!parsed.success) throw new DomainError("invalid_request", 422);

    const { eventId } = await context.params;
    const accepted = await purchaseTicket({
      eventId,
      purchaser: {
        participantName: parsed.data.participantName,
        participantEmail: parsed.data.participantEmail,
      },
      cardNumber: parsed.data.cardNumber,
    });
    return NextResponse.json(accepted, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
