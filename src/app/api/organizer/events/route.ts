import { NextRequest, NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { createEvent, listOrganizerEvents } from "@/modules/events/events.service";
import { eventInputSchema } from "@/lib/validation";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    return NextResponse.json({ events: await listOrganizerEvents(organizer.id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError("invalid_request", 422);
    }
    const parsed = eventInputSchema.safeParse(body);
    if (!parsed.success) throw new DomainError("invalid_request", 422);
    const event = await createEvent(organizer.id, parsed.data);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
