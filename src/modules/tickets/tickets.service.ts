import type { QueryResultRow } from "pg";
import type { EventStatus, TicketStatus, TicketSummary } from "@/lib/domain";
import { query } from "@/lib/db";
import { DomainError } from "@/lib/errors";

interface TicketRow extends QueryResultRow {
  id: string;
  event_id: string;
  participant_id: string | null;
  ticket_code: string;
  status: TicketStatus;
  price_cents: number;
  checked_in_at: Date | string | null;
  created_at: Date | string;
}

interface ParticipantTicketRow extends TicketRow {
  event_name: string;
  starts_at: Date | string;
  venue: string;
  event_status: EventStatus;
}

export interface ParticipantTicketSummary extends TicketSummary {
  eventName: string;
  startsAt: string;
  venue: string;
  eventStatus: EventStatus;
}

interface PartnerTicketRow extends QueryResultRow {
  id: string;
  event_id: string;
  ticket_code: string;
  status: TicketStatus;
  price_cents: number;
  created_at: Date | string;
}

export interface PartnerTicketDetails {
  ticketId: string;
  eventId: string;
  status: TicketStatus;
  ticketCode: string;
  priceCents: number;
  createdAt: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toTicketSummary(row: TicketRow): TicketSummary {
  return {
    id: row.id,
    eventId: row.event_id,
    participantId: row.participant_id,
    code: row.ticket_code,
    status: row.status,
    priceCents: Number(row.price_cents),
    checkedInAt: row.checked_in_at === null ? null : new Date(row.checked_in_at).toISOString(),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function listParticipantTickets(participantId: string): Promise<ParticipantTicketSummary[]> {
  const result = await query<ParticipantTicketRow>(
    `SELECT t.id, t.event_id, t.participant_id, t.ticket_code, t.status, t.price_cents,
            t.checked_in_at, t.created_at, e.name AS event_name, e.starts_at, e.venue,
            e.status AS event_status
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     WHERE t.participant_id = $1
     ORDER BY t.created_at DESC, t.id`,
    [participantId],
  );
  return result.rows.map((row) => ({
    ...toTicketSummary(row),
    eventName: row.event_name,
    startsAt: new Date(row.starts_at).toISOString(),
    venue: row.venue,
    eventStatus: row.event_status,
  }));
}

export async function getPartnerTicket(ticketId: string): Promise<PartnerTicketDetails> {
  if (!UUID_PATTERN.test(ticketId)) throw new DomainError("ticket_not_found", 404);
  const result = await query<PartnerTicketRow>(
    `SELECT id, event_id, ticket_code, status, price_cents, created_at
     FROM tickets
     WHERE id = $1`,
    [ticketId],
  );
  const ticket = result.rows[0];
  if (!ticket) throw new DomainError("ticket_not_found", 404);
  return {
    ticketId: ticket.id,
    eventId: ticket.event_id,
    status: ticket.status,
    ticketCode: ticket.ticket_code,
    priceCents: Number(ticket.price_cents),
    createdAt: new Date(ticket.created_at).toISOString(),
  };
}
