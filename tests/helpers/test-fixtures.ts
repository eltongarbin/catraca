import { randomUUID } from "node:crypto";
import { query } from "../../src/lib/db.js";
import { createEvent, publishEvent } from "../../src/modules/events/events.service.js";
import { hashPassword } from "../../src/modules/auth/security.js";
import type { TicketStatus } from "../../src/lib/domain.js";

const TEST_PASSWORD = "Catraca-local-test-password-2026";

export interface TestActor {
  id: string;
  email: string;
  displayName: string;
  password: string;
}

export interface TestEventOptions {
  name?: string;
  startsAt?: string;
  venue?: string;
  capacity?: number;
  priceCents?: number;
}

export interface TestFixture {
  organizer: TestActor;
  participant: TestActor;
  createOrganizer(): Promise<TestActor>;
  createParticipant(): Promise<TestActor>;
  trackEvent(eventId: string): void;
  createPublishedEvent(options?: TestEventOptions): Promise<{
    id: string;
    name: string;
    organizerId: string;
    capacity: number;
    priceCents: number;
  }>;
  insertTicket(input: {
    eventId: string;
    status: TicketStatus;
    priceCents?: number;
    ticketCode?: string;
    participantId?: string | null;
  }): Promise<{ id: string; ticketCode: string }>;
  insertPaymentJob(input: {
    eventId: string;
    ticketId: string;
    approved: boolean;
    runAt?: Date;
  }): Promise<string>;
  cleanup(): Promise<void>;
}

export async function createTestFixture(): Promise<TestFixture> {
  const userIds = new Set<string>();
  const eventIds = new Set<string>();

  async function createActor(role: "organizer" | "participant"): Promise<TestActor> {
    const id = randomUUID();
    const email = `test-${id}@catraca.invalid`;
    const displayName = role === "organizer" ? "Organizador de teste" : "Participante de teste";
    const passwordHash = await hashPassword(TEST_PASSWORD);
    await query(
      `INSERT INTO users (id, email, display_name, password_hash, role)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, email, displayName, passwordHash, role],
    );
    userIds.add(id);
    return { id, email, displayName, password: TEST_PASSWORD };
  }

  const organizer = await createActor("organizer");
  const participant = await createActor("participant");

  return {
    organizer,
    participant,
    createOrganizer: () => createActor("organizer"),
    createParticipant: () => createActor("participant"),
    trackEvent(eventId) {
      eventIds.add(eventId);
    },
    async createPublishedEvent(options = {}) {
      const event = await createEvent(organizer.id, {
        name: options.name ?? `Evento de teste ${randomUUID().slice(0, 8)}`,
        startsAt: options.startsAt ?? new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
        venue: options.venue ?? "Espaço local de testes",
        capacity: options.capacity ?? 10,
        priceCents: options.priceCents ?? 5_000,
      });
      eventIds.add(event.id);
      await publishEvent(organizer.id, event.id);
      return {
        id: event.id,
        name: event.name,
        organizerId: event.organizerId,
        capacity: event.capacity,
        priceCents: event.priceCents,
      };
    },
    async insertTicket(input) {
      const ticketCode = input.ticketCode ?? `TEST-${randomUUID().replaceAll("-", "").slice(0, 20).toUpperCase()}`;
      const result = await query<{ id: string }>(
        `INSERT INTO tickets (
           event_id, participant_id, participant_name, participant_email,
           ticket_code, status, price_cents
         ) VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id`,
        [
          input.eventId,
          input.participantId === undefined ? participant.id : input.participantId,
          participant.displayName,
          participant.email,
          ticketCode,
          input.status,
          input.priceCents ?? 5_000,
        ],
      );
      return { id: result.rows[0]!.id, ticketCode };
    },
    async insertPaymentJob(input) {
      const result = await query<{ id: string }>(
        `INSERT INTO payment_jobs (ticket_id, event_id, approved, run_at)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [input.ticketId, input.eventId, input.approved, input.runAt ?? new Date(Date.now() - 1_000)],
      );
      return result.rows[0]!.id;
    },
    async cleanup() {
      const events = [...eventIds];
      const users = [...userIds];
      if (events.length > 0) {
        await query("DELETE FROM check_ins WHERE event_id = ANY($1::uuid[])", [events]);
        await query("DELETE FROM payment_jobs WHERE event_id = ANY($1::uuid[])", [events]);
        await query("DELETE FROM tickets WHERE event_id = ANY($1::uuid[])", [events]);
        await query("DELETE FROM events WHERE id = ANY($1::uuid[])", [events]);
      }
      if (users.length > 0) {
        await query("DELETE FROM sessions WHERE user_id = ANY($1::uuid[])", [users]);
        await query("DELETE FROM users WHERE id = ANY($1::uuid[])", [users]);
      }
      eventIds.clear();
      userIds.clear();
    },
  };
}
