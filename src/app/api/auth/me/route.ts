import { NextRequest, NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import { resolveSession, SESSION_COOKIE_NAME } from "@/modules/auth/auth.service";

export async function GET(request: NextRequest): Promise<NextResponse> {
  try {
    const principal = await resolveSession(request.cookies.get(SESSION_COOKIE_NAME)?.value);
    if (!principal) return errorResponse(new DomainError("unauthorized", 401));
    return NextResponse.json({ principal });
  } catch (error) {
    return errorResponse(error);
  }
}
