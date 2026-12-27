import { NextResponse } from "next/server";
import { errorResponse } from "@/lib/errors";
import { listPublicEvents } from "@/modules/events/events.service";

export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json({ events: await listPublicEvents() });
  } catch (error) {
    return errorResponse(error);
  }
}
