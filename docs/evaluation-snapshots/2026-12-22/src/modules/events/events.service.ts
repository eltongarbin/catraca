import type { PoolClient, QueryResultRow } from "pg";
import type { PublicEvent } from "@/lib/domain";
import { query, withTransaction } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { cancelEventTicketsInTransaction } from "@/modules/tickets/cancellation.service";
import type { z } from "zod";
import { eventInputSchema } from "@/lib/validation";

type EventInput = z.infer<typeof eventInputSchema>;

interface EventRow extends QueryResultRow {
  id: string;
  organizer_id: string;
  name: string;
  starts_at: Date | string;
  venue: string;
  capacity: number;
  price_cents: number;
  status: PublicEvent["status"];
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function toPublicEvent(row: EventRow): PublicEvent {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    name: row.name,
    startsAt: new Date(row.starts_at).toISOString(),
    venue: row.venue,
    capacity: Number(row.capacity),
    priceCents: Number(row.price_cents),
    status: row.status,
  };
}

async function getOwnedEvent(
  client: PoolClient,
  organizerId: string,
  eventId: string,
): Promise<EventRow> {
  if (!UUID_PATTERN.test(eventId)) throw new DomainError("not_found", 404);
  const result = await client.query<EventRow>(
    `SELECT id, organizer_id, name, starts_at, venue, capacity, price_cents, status
     FROM events
     WHERE id = $1 AND organizer_id = $2
     FOR UPDATE`,
    [eventId, organizerId],
  );
  const event = result.rows[0];
  if (!event) throw new DomainError("not_found", 404);
  if (event.status === "cancelled") throw new DomainError("event_cancelled", 409);
  return event;
}

export async function createEvent(organizerId: string, input: EventInput): Promise<PublicEvent> {
  const result = await query<EventRow>(
    `INSERT INTO events (organizer_id, name, starts_at, venue, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, organizer_id, name, starts_at, venue, capacity, price_cents, status`,
    [organizerId, input.name, new Date(input.startsAt), input.venue, input.capacity, input.priceCents],
  );
  return toPublicEvent(result.rows[0]!);
}

export async function updateEvent(
  organizerId: string,
  eventId: string,
  input: EventInput,
): Promise<PublicEvent> {
  return withTransaction(async (client) => {
    const event = await getOwnedEvent(client, organizerId, eventId);
    const occupancy = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
       FROM tickets
       WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [event.id],
    );
    if (input.capacity < Number(occupancy.rows[0]?.count ?? 0)) {
      throw new DomainError("capacity_below_occupied", 409);
    }
    const result = await client.query<EventRow>(
      `UPDATE events
       SET name = $3, starts_at = $4, venue = $5, capacity = $6,
           price_cents = $7, updated_at = now()
       WHERE id = $1 AND organizer_id = $2
       RETURNING id, organizer_id, name, starts_at, venue, capacity, price_cents, status`,
      [event.id, organizerId, input.name, new Date(input.startsAt), input.venue, input.capacity, input.priceCents],
    );
    return toPublicEvent(result.rows[0]!);
  });
}

export async function publishEvent(organizerId: string, eventId: string): Promise<PublicEvent> {
  return withTransaction(async (client) => {
    const event = await getOwnedEvent(client, organizerId, eventId);
    if (new Date(event.starts_at).getTime() <= Date.now()) {
      throw new DomainError("invalid_request", 422);
    }
    const result = await client.query<EventRow>(
      `UPDATE events
       SET status = 'published', published_at = COALESCE(published_at, now()), updated_at = now()
       WHERE id = $1 AND organizer_id = $2
       RETURNING id, organizer_id, name, starts_at, venue, capacity, price_cents, status`,
      [event.id, organizerId],
    );
    return toPublicEvent(result.rows[0]!);
  });
}

export async function listPublicEvents(): Promise<PublicEvent[]> {
  const result = await query<EventRow>(
    `SELECT e.id, e.organizer_id, e.name, e.starts_at, e.venue,
            e.capacity, e.price_cents, e.status
     FROM events e
     LEFT JOIN (
       SELECT event_id, count(*)::int AS occupied
       FROM tickets
       WHERE status IN ('pending', 'confirmed')
       GROUP BY event_id
     ) t ON t.event_id = e.id
     WHERE e.status = 'published' AND e.starts_at > now()
       AND e.capacity > COALESCE(t.occupied, 0)
     ORDER BY e.starts_at ASC`,
  );
  return result.rows.map(toPublicEvent);
}

interface PartnerEventRow extends QueryResultRow {
  id: string;
  name: string;
  starts_at: Date | string;
  venue: string;
  available: number | string;
  price_cents: number | string;
}

export interface PartnerEventSummary {
  id: string;
  name: string;
  startsAt: string;
  venue: string;
  available: number;
  priceCents: number;
}

export async function listPartnerEvents(): Promise<PartnerEventSummary[]> {
  const result = await query<PartnerEventRow>(
    `SELECT e.id, e.name, e.starts_at, e.venue, e.price_cents,
            GREATEST(e.capacity - COALESCE(t.occupied, 0), 0)::int AS available
     FROM events e
     LEFT JOIN (
       SELECT event_id, count(*)::int AS occupied
       FROM tickets
       WHERE status IN ('pending', 'confirmed')
       GROUP BY event_id
     ) t ON t.event_id = e.id
     WHERE e.status = 'published' AND e.starts_at > now()
       AND e.capacity > COALESCE(t.occupied, 0)
     ORDER BY e.starts_at ASC`,
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name,
    startsAt: new Date(row.starts_at).toISOString(),
    venue: row.venue,
    available: Number(row.available),
    priceCents: Number(row.price_cents),
  }));
}

export async function listOrganizerEvents(organizerId: string): Promise<PublicEvent[]> {
  const result = await query<EventRow>(
    `SELECT id, organizer_id, name, starts_at, venue, capacity, price_cents, status
     FROM events
     WHERE organizer_id = $1
     ORDER BY starts_at ASC, created_at DESC`,
    [organizerId],
  );
  return result.rows.map(toPublicEvent);
}

export async function getPublicEvent(eventId: string): Promise<PublicEvent | null> {
  if (!UUID_PATTERN.test(eventId)) return null;
  const result = await query<EventRow>(
    `SELECT id, organizer_id, name, starts_at, venue, capacity, price_cents, status
     FROM events
     WHERE id = $1 AND status = 'published' AND starts_at > now()`,
    [eventId],
  );
  return result.rows[0] ? toPublicEvent(result.rows[0]) : null;
}

export async function getOrganizerEvent(organizerId: string, eventId: string): Promise<PublicEvent> {
  if (!UUID_PATTERN.test(eventId)) throw new DomainError("not_found", 404);
  const result = await query<EventRow>(
    `SELECT id, organizer_id, name, starts_at, venue, capacity, price_cents, status
     FROM events
     WHERE id = $1 AND organizer_id = $2`,
    [eventId, organizerId],
  );
  if (!result.rows[0]) throw new DomainError("not_found", 404);
  return toPublicEvent(result.rows[0]);
}

export async function cancelOwnedEvent(organizerId: string, eventId: string): Promise<PublicEvent> {
  if (!UUID_PATTERN.test(eventId)) throw new DomainError("not_found", 404);
  return withTransaction(async (client) => {
    const eventResult = await client.query<EventRow>(
      `SELECT id, organizer_id, name, starts_at, venue, capacity, price_cents, status
       FROM events
       WHERE id = $1 AND organizer_id = $2
       FOR UPDATE`,
      [eventId, organizerId],
    );
    const event = eventResult.rows[0];
    if (!event) throw new DomainError("not_found", 404);
    if (event.status !== "cancelled") {
      await cancelEventTicketsInTransaction(client, event.id);
    }
    const updated = await client.query<EventRow>(
      `SELECT id, organizer_id, name, starts_at, venue, capacity, price_cents, status
       FROM events WHERE id = $1`,
      [event.id],
    );
    return toPublicEvent(updated.rows[0]!);
  });
}
