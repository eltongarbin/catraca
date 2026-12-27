import { NextRequest, NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { invalidateSession, SESSION_COOKIE_NAME } from "@/modules/auth/auth.service";

export async function POST(request: NextRequest): Promise<NextResponse> {
  try {
    await invalidateSession(request.cookies.get(SESSION_COOKIE_NAME)?.value);
    const response = new NextResponse(null, { status: 204 });
    response.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
