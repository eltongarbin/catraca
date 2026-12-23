import { NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import { getPublicEvent } from "@/modules/events/events.service";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

export async function GET(_request: Request, context: RouteContext): Promise<NextResponse> {
  try {
    const { eventId } = await context.params;
    const event = await getPublicEvent(eventId);
    if (!event) throw new DomainError("not_found", 404);
    return NextResponse.json({ event });
  } catch (error) {
    return errorResponse(error);
  }
}
