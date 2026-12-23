import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { assertPartnerTicketId, requirePartnerApiKey } from "@/modules/partner-api/partner-api.service";
import { getPartnerTicket } from "@/modules/tickets/tickets.service";

interface RouteContext {
  params: Promise<{ ticketId: string }>;
}

export async function GET(request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    await requirePartnerApiKey(request.headers.get("X-Api-Key"));
    const { ticketId } = await context.params;
    assertPartnerTicketId(ticketId);
    const ticket = await getPartnerTicket(ticketId);
    return NextResponse.json(ticket);
  } catch (error) {
    return errorResponse(error);
  }
}
