import assert from "node:assert/strict";
import { pool, query } from "../src/lib/db.js";
import { DomainError } from "../src/lib/errors.js";
import { purchaseTicket } from "../src/modules/tickets/purchase.service.js";
import { createTestFixture } from "../tests/helpers/test-fixtures.js";

async function runAcceptance(): Promise<void> {
  const fixture = await createTestFixture();
  try {
    for (let round = 1; round <= 2; round += 1) {
      const event = await fixture.createPublishedEvent({
        name: `Concorrência de aceite ${round}`,
        capacity: 5,
      });
      const attempts = await Promise.allSettled(Array.from({ length: 30 }, () => purchaseTicket({
        eventId: event.id,
        purchaser: {
          participantId: fixture.participant.id,
          participantName: fixture.participant.displayName,
          participantEmail: fixture.participant.email,
        },
        cardNumber: `${"4".repeat(12)}0001`,
      })));

      const accepted = attempts.filter((attempt) => attempt.status === "fulfilled");
      const rejected = attempts.filter((attempt) => attempt.status === "rejected");
      assert.equal(accepted.length, 5, `round ${round}: exactly the five available seats should be accepted`);
      assert.equal(rejected.length, 25, `round ${round}: the other 25 purchases should be rejected`);
      assert.ok(rejected.every((attempt) => attempt.status === "rejected"
        && attempt.reason instanceof DomainError
        && attempt.reason.code === "sold_out"),
      `round ${round}: every rejection should be the sold_out domain error`);

      const persisted = await query<{ tickets: string; occupied: string; jobs: string }>(
        `SELECT count(*)::text AS tickets,
                count(*) FILTER (WHERE status IN ('pending', 'confirmed'))::text AS occupied,
                (SELECT count(*)::text FROM payment_jobs WHERE event_id = $1) AS jobs
         FROM tickets WHERE event_id = $1`,
        [event.id],
      );
      assert.equal(Number(persisted.rows[0]?.tickets), 5, `round ${round}: exactly five tickets should persist`);
      assert.equal(Number(persisted.rows[0]?.occupied), 5, `round ${round}: capacity should be fully reserved`);
      assert.equal(Number(persisted.rows[0]?.jobs), 5, `round ${round}: every accepted ticket should have a payment job`);

      console.log(`Acceptance concurrency round ${round}: 5 accepted, 25 sold_out, capacity 5.`);
    }
  } finally {
    await fixture.cleanup();
    await pool.end();
  }
}

void runAcceptance().catch((error: unknown) => {
  console.error("Acceptance suite failed:", error instanceof Error ? error.message : "unknown error");
  process.exitCode = 1;
});
