import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DomainError, errorResponse } from "@/lib/errors";
import { cardNumberSchema } from "@/lib/validation";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { purchaseTicket } from "@/modules/tickets/purchase.service";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

const webPurchaseSchema = z.object({ cardNumber: cardNumberSchema }).strict();

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const participant = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "participant");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError("invalid_request", 422);
    }
    const parsed = webPurchaseSchema.safeParse(body);
    if (!parsed.success) throw new DomainError("invalid_request", 422);

    const { eventId } = await context.params;
    const accepted = await purchaseTicket({
      eventId,
      purchaser: {
        participantName: participant.displayName,
        participantEmail: participant.email,
        participantId: participant.id,
      },
      cardNumber: parsed.data.cardNumber,
    });
    return NextResponse.json(accepted, { status: 202 });
  } catch (error) {
    return errorResponse(error);
  }
}
