import type { QueryResultRow } from "pg";
import { query } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { verifyApiKey } from "@/modules/auth/security";

interface ApiKeyRow extends QueryResultRow {
  key_hash: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function matchesPartnerApiKey(apiKey: string, keyHashes: readonly string[]): boolean {
  let valid = false;
  for (const keyHash of keyHashes) {
    // Evaluate every active key to avoid returning early on a match.
    valid = verifyApiKey(apiKey, keyHash) || valid;
  }
  return valid;
}

export async function requirePartnerApiKey(apiKey: string | null): Promise<void> {
  if (!apiKey) throw new DomainError("unauthorized", 401);

  const result = await query<ApiKeyRow>(
    `SELECT key_hash FROM partner_api_keys WHERE active = true`,
  );
  // The provided key is evaluated in memory only, without logging or persistence.
  if (!matchesPartnerApiKey(apiKey, result.rows.map((row) => row.key_hash))) {
    throw new DomainError("unauthorized", 401);
  }
}

export function assertPartnerTicketId(ticketId: string): void {
  if (!UUID_PATTERN.test(ticketId)) throw new DomainError("ticket_not_found", 404);
}
