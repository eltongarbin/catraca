import { NextRequest, NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { getOrganizerEvent, updateEvent } from "@/modules/events/events.service";
import { eventInputSchema } from "@/lib/validation";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    const { eventId } = await context.params;
    return NextResponse.json({ event: await getOrganizerEvent(organizer.id, eventId) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    const { eventId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError("invalid_request", 422);
    }
    const parsed = eventInputSchema.safeParse(body);
    if (!parsed.success) throw new DomainError("invalid_request", 422);
    return NextResponse.json({ event: await updateEvent(organizer.id, eventId, parsed.data) });
  } catch (error) {
    return errorResponse(error);
  }
}
