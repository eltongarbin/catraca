import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { getEventMetrics } from "@/modules/operations/operations.service";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

export async function GET(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    const { eventId } = await context.params;
    const metrics = await getEventMetrics(organizer.id, eventId);
    return NextResponse.json(metrics);
  } catch (error) {
    return errorResponse(error);
  }
}
