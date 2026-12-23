import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { publishEvent } from "@/modules/events/events.service";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    const { eventId } = await context.params;
    return NextResponse.json({ event: await publishEvent(organizer.id, eventId) });
  } catch (error) {
    return errorResponse(error);
  }
}
