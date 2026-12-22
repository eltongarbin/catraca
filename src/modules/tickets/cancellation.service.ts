import type { PoolClient, QueryResultRow } from "pg";
import { withTransaction } from "@/lib/db";

interface EventStateRow extends QueryResultRow {
  id: string;
  status: string;
}

interface LockedTicketRow extends QueryResultRow {
  id: string;
}

/**
 * Apply ticket/job cancellation after the caller has locked the event row.
 * Lock order is event -> tickets -> payment jobs, shared with the payment worker.
 */
export async function cancelEventTicketsInTransaction(client: PoolClient, eventId: string): Promise<void> {
  await client.query(
    `UPDATE events
     SET status = 'cancelled', cancelled_at = COALESCE(cancelled_at, now()), updated_at = now()
     WHERE id = $1 AND status <> 'cancelled'`,
    [eventId],
  );

  const tickets = await client.query<LockedTicketRow>(
    `SELECT id
     FROM tickets
     WHERE event_id = $1 AND status IN ('pending', 'confirmed')
     ORDER BY id
     FOR UPDATE`,
    [eventId],
  );
  const ticketIds = tickets.rows.map(({ id }) => id);

  if (ticketIds.length > 0) {
    await client.query(
      `UPDATE tickets
       SET status = CASE status
           WHEN 'pending' THEN 'cancelled'
           WHEN 'confirmed' THEN 'refunded'
         END,
         updated_at = now()
       WHERE id = ANY($1::uuid[]) AND status IN ('pending', 'confirmed')`,
      [ticketIds],
    );
  }

  await client.query(
    `UPDATE payment_jobs
     SET status = 'completed', completed_at = COALESCE(completed_at, now())
     WHERE event_id = $1 AND status = 'pending'`,
    [eventId],
  );
}

/** Cancel an event and its tickets atomically; a missing/already-cancelled event is a no-op. */
export async function cancelEventTickets(eventId: string): Promise<void> {
  await withTransaction(async (client) => {
    const result = await client.query<EventStateRow>(
      `SELECT id, status FROM events WHERE id = $1 FOR UPDATE`,
      [eventId],
    );
    const event = result.rows[0];
    if (!event || event.status === "cancelled") return;
    await cancelEventTicketsInTransaction(client, event.id);
  });
}
