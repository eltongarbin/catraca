import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { requirePartnerApiKey } from "@/modules/partner-api/partner-api.service";
import { listPartnerEvents } from "@/modules/events/events.service";

export async function GET(request: Request): Promise<NextResponse> {
  try {
    await requirePartnerApiKey(request.headers.get("X-Api-Key"));
    const events = await listPartnerEvents();
    return NextResponse.json({ events });
  } catch (error) {
    return errorResponse(error);
  }
}
