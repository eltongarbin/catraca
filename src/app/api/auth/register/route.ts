import { NextRequest, NextResponse } from "next/server";
import { DomainError, errorResponse } from "@/lib/errors";
import {
  registerParticipant,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "@/modules/auth/auth.service";
import { registerSchema } from "@/modules/auth/validation";

export async function POST(request: NextRequest): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(new DomainError("invalid_request", 422));
  }
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) return errorResponse(new DomainError("invalid_request", 422));

  try {
    const { principal, token } = await registerParticipant(parsed.data);
    const response = NextResponse.json({ principal }, { status: 201 });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
