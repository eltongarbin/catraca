import { randomBytes, randomInt } from "node:crypto";
import type { PoolClient, QueryResultRow } from "pg";
import type { PurchaseAccepted } from "@/lib/domain";
import { withTransaction } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import { anonymousPurchaseInputSchema, purchaseInputSchema } from "./validation";

interface EventInventoryRow extends QueryResultRow {
  id: string;
  starts_at: Date | string;
  capacity: number;
  price_cents: number;
  status: string;
}

interface TicketInsertRow extends QueryResultRow {
  id: string;
}

export type PurchaseRequest = {
  eventId: string;
  cardNumber: string;
  purchaser:
    | { participantId: string; participantName: string; participantEmail: string }
    | { participantId?: never; participantName?: never; participantEmail: string };
};

export interface PaymentDecision {
  approved: boolean;
  delayMs: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function paymentDecisionForCard(cardNumber: string): PaymentDecision {
  const suffix = cardNumber.slice(-4);
  const slow = suffix === "0003" || suffix === "0004";
  return {
    approved: suffix === "0001" || suffix === "0003",
    delayMs: slow ? randomInt(30_000, 40_001) : randomInt(2_000, 5_001),
  };
}

export async function purchaseTicket(request: PurchaseRequest): Promise<PurchaseAccepted> {
  const parsed = request.purchaser.participantId === undefined
    ? anonymousPurchaseInputSchema.safeParse({
      participantEmail: request.purchaser.participantEmail,
      cardNumber: request.cardNumber,
    })
    : purchaseInputSchema.safeParse({
      participantName: request.purchaser.participantName,
      participantEmail: request.purchaser.participantEmail,
      cardNumber: request.cardNumber,
    });
  if (!parsed.success) throw new DomainError("invalid_request", 422);
  const participantName = "participantName" in parsed.data ? parsed.data.participantName : null;
  if (request.purchaser.participantId && !UUID_PATTERN.test(request.purchaser.participantId)) {
    throw new DomainError("invalid_request", 422);
  }

  // Reduce the card number to the simulated outcome before opening the transaction.
  // The PAN is never passed to SQL, retained in a job, or included in an error.
  const decision = paymentDecisionForCard(parsed.data.cardNumber);
  const runAt = new Date(Date.now() + decision.delayMs);
  const ticketCode = randomBytes(12).toString("hex").toUpperCase();

  return withTransaction(async (client) => {
    if (!UUID_PATTERN.test(request.eventId)) throw new DomainError("event_not_available", 404);
    const eventResult = await client.query<EventInventoryRow>(
      `SELECT id, starts_at, capacity, price_cents, status
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [request.eventId],
    );
    const event = eventResult.rows[0];
    if (!event || event.status !== "published" || new Date(event.starts_at).getTime() <= Date.now()) {
      throw new DomainError("event_not_available", 404);
    }

    const occupiedResult = await client.query<{ occupied: string }>(
      `SELECT count(*)::text AS occupied
       FROM tickets
       WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [event.id],
    );
    if (Number(occupiedResult.rows[0]?.occupied ?? 0) >= Number(event.capacity)) {
      throw new DomainError("sold_out", 409);
    }

    const ticketResult = await client.query<TicketInsertRow>(
      `INSERT INTO tickets (
         event_id, participant_id, participant_name, participant_email,
         ticket_code, status, price_cents
       ) VALUES ($1, $2, $3, $4, $5, 'pending', $6)
       RETURNING id`,
      [
        event.id,
        request.purchaser.participantId ?? null,
        participantName,
        parsed.data.participantEmail,
        ticketCode,
        Number(event.price_cents),
      ],
    );
    const ticketId = ticketResult.rows[0]!.id;
    await enqueuePaymentJob(client, ticketId, event.id, decision.approved, runAt);

    return {
      ticketId,
      status: "pending",
      ticketCode,
      priceCents: Number(event.price_cents),
    };
  });
}

async function enqueuePaymentJob(
  client: PoolClient,
  ticketId: string,
  eventId: string,
  approved: boolean,
  runAt: Date,
): Promise<void> {
  await client.query(
    `INSERT INTO payment_jobs (ticket_id, event_id, approved, run_at)
     VALUES ($1, $2, $3, $4)`,
    [ticketId, eventId, approved, runAt],
  );
}
