import { NextResponse } from "next/server";

export class DomainError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message = code,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof DomainError) {
    return NextResponse.json({ error: error.code }, { status: error.status });
  }
  console.error("Unhandled request error", error instanceof Error ? error.message : "unknown error");
  return NextResponse.json({ error: "internal_error" }, { status: 500 });
}
