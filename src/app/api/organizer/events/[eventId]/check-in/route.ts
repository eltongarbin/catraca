import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DomainError, errorResponse } from "@/lib/errors";
import { SESSION_COOKIE_NAME, requireRole } from "@/modules/auth/auth.service";
import { checkIn } from "@/modules/operations/operations.service";

interface RouteContext {
  params: Promise<{ eventId: string }>;
}

const checkInSchema = z.object({ ticketCode: z.string().trim().min(1).max(64) }).strict();

export async function POST(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  try {
    const organizer = await requireRole(request.cookies.get(SESSION_COOKIE_NAME)?.value, "organizer");
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new DomainError("invalid_request", 422);
    }
    const parsed = checkInSchema.safeParse(body);
    if (!parsed.success) throw new DomainError("invalid_request", 422);

    const { eventId } = await context.params;
    const message = await checkIn({
      organizerId: organizer.id,
      eventId,
      ticketCode: parsed.data.ticketCode,
    });
    return NextResponse.json({ message });
  } catch (error) {
    return errorResponse(error);
  }
}
