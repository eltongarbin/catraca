import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { listParticipantTickets } from "@/modules/tickets/tickets.service";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const participant = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "participant");
    const tickets = await listParticipantTickets(participant.id);
    return NextResponse.json({ tickets });
  } catch (error) {
    return errorResponse(error);
  }
}
