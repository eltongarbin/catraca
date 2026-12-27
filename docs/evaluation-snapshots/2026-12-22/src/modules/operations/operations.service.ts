import type { QueryResultRow } from "pg";
import { CHECK_IN_MESSAGES, type TicketStatus } from "@/lib/domain";
import { query, withTransaction } from "@/lib/db";
import { DomainError } from "@/lib/errors";

interface OwnedEventRow extends QueryResultRow {
  id: string;
  status: string;
}

interface TicketForCheckInRow extends QueryResultRow {
  id: string;
  status: TicketStatus;
}

interface CheckInRow extends QueryResultRow {
  id: string;
}

interface EventMetricsRow extends QueryResultRow {
  id: string;
  capacity: number | string;
  status: string;
  pending: string;
  confirmed: string;
  declined: string;
  cancelled: string;
  refunded: string;
  check_ins: string;
  gross_revenue_cents: string;
  refunds_cents: string;
}

export interface EventMetrics {
  eventId: string;
  capacity: number;
  occupied: number;
  available: number;
  byStatus: Record<TicketStatus, number>;
  checkIns: number;
  grossRevenueCents: number;
  refundsCents: number;
  netRevenueCents: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function checkInMessage(
  eventStatus: string,
  ticketStatus: TicketStatus | null,
  alreadyCheckedIn: boolean,
): string | null {
  if (ticketStatus === null) return CHECK_IN_MESSAGES.invalid;
  if (eventStatus === "cancelled") return CHECK_IN_MESSAGES.cancelled;
  if (ticketStatus !== "confirmed") return CHECK_IN_MESSAGES.unconfirmed;
  if (alreadyCheckedIn) return CHECK_IN_MESSAGES.used;
  return null;
}

export async function checkIn(input: {
  organizerId: string;
  eventId: string;
  ticketCode: string;
}): Promise<string> {
  if (!UUID_PATTERN.test(input.eventId)) throw new DomainError("not_found", 404);

  return withTransaction(async (client) => {
    const eventResult = await client.query<OwnedEventRow>(
      `SELECT id, status
       FROM events
       WHERE id = $1 AND organizer_id = $2
       FOR UPDATE`,
      [input.eventId, input.organizerId],
    );
    const event = eventResult.rows[0];
    if (!event) throw new DomainError("not_found", 404);

    const ticketResult = await client.query<TicketForCheckInRow>(
      `SELECT id, status
       FROM tickets
       WHERE event_id = $1 AND ticket_code = $2
       FOR UPDATE`,
      [event.id, input.ticketCode],
    );
    const ticket = ticketResult.rows[0];
    const preflightMessage = checkInMessage(event.status, ticket?.status ?? null, false);
    if (preflightMessage) return preflightMessage;

    const existingCheckIn = await client.query<CheckInRow>(
      `SELECT id FROM check_ins WHERE ticket_id = $1`,
      [ticket!.id],
    );
    const duplicateMessage = checkInMessage(event.status, ticket!.status, existingCheckIn.rows.length > 0);
    if (duplicateMessage) return duplicateMessage;

    const inserted = await client.query<CheckInRow>(
      `INSERT INTO check_ins (ticket_id, event_id, checked_in_by)
       VALUES ($1, $2, $3)
       ON CONFLICT (ticket_id) DO NOTHING
       RETURNING id`,
      [ticket.id, event.id, input.organizerId],
    );
    if (!inserted.rows[0]) return CHECK_IN_MESSAGES.used;

    await client.query(
      `UPDATE tickets SET checked_in_at = now(), updated_at = now() WHERE id = $1`,
      [ticket.id],
    );
    return CHECK_IN_MESSAGES.accepted;
  });
}

export async function getEventMetrics(
  organizerId: string,
  eventId: string,
): Promise<EventMetrics> {
  if (!UUID_PATTERN.test(eventId)) throw new DomainError("not_found", 404);

  const result = await query<EventMetricsRow>(
    `WITH ticket_totals AS (
       SELECT event_id,
              count(*) FILTER (WHERE status = 'pending')::text AS pending,
              count(*) FILTER (WHERE status = 'confirmed')::text AS confirmed,
              count(*) FILTER (WHERE status = 'declined')::text AS declined,
              count(*) FILTER (WHERE status = 'cancelled')::text AS cancelled,
              count(*) FILTER (WHERE status = 'refunded')::text AS refunded,
              COALESCE(sum(price_cents) FILTER (WHERE status IN ('confirmed', 'refunded')), 0)::text AS gross_revenue_cents,
              COALESCE(sum(price_cents) FILTER (WHERE status = 'refunded'), 0)::text AS refunds_cents
       FROM tickets
       GROUP BY event_id
     ), check_in_totals AS (
       SELECT event_id, count(*)::text AS check_ins
       FROM check_ins
       GROUP BY event_id
     )
     SELECT e.id, e.capacity, e.status,
            COALESCE(t.pending, '0') AS pending,
            COALESCE(t.confirmed, '0') AS confirmed,
            COALESCE(t.declined, '0') AS declined,
            COALESCE(t.cancelled, '0') AS cancelled,
            COALESCE(t.refunded, '0') AS refunded,
            COALESCE(c.check_ins, '0') AS check_ins,
            COALESCE(t.gross_revenue_cents, '0') AS gross_revenue_cents,
            COALESCE(t.refunds_cents, '0') AS refunds_cents
     FROM events e
     LEFT JOIN ticket_totals t ON t.event_id = e.id
     LEFT JOIN check_in_totals c ON c.event_id = e.id
     WHERE e.id = $1 AND e.organizer_id = $2`,
    [eventId, organizerId],
  );
  const row = result.rows[0];
  if (!row) throw new DomainError("not_found", 404);

  const byStatus: Record<TicketStatus, number> = {
    pending: Number(row.pending),
    confirmed: Number(row.confirmed),
    declined: Number(row.declined),
    cancelled: Number(row.cancelled),
    refunded: Number(row.refunded),
  };
  const capacity = Number(row.capacity);
  const occupied = byStatus.pending + byStatus.confirmed;
  const grossRevenueCents = Number(row.gross_revenue_cents);
  const refundsCents = Number(row.refunds_cents);

  return {
    eventId: row.id,
    capacity,
    occupied,
    available: row.status === "cancelled" ? 0 : Math.max(0, capacity - occupied),
    byStatus,
    checkIns: Number(row.check_ins),
    grossRevenueCents,
    refundsCents,
    netRevenueCents: grossRevenueCents - refundsCents,
  };
}
