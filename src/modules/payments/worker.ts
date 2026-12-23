import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import type { QueryResultRow } from "pg";
import { pool, withTransaction } from "../../lib/db.js";

interface DueJobCandidate extends QueryResultRow {
  id: string;
  event_id: string;
  ticket_id: string;
}

interface PaymentJobRow extends QueryResultRow {
  id: string;
  approved: boolean;
  run_at: Date | string;
  status: string;
}

interface TicketStatusRow extends QueryResultRow {
  id: string;
  status: string;
}

/**
 * Claims and processes one due payment job in a single transaction. Locking the
 * event row while selecting lets concurrent workers skip busy events and keeps
 * the shared event -> ticket -> job order used by event cancellation.
 */
export async function processOneDuePaymentJob(): Promise<boolean> {
  return withTransaction(async (client) => {
    const candidateResult = await client.query<DueJobCandidate>(
      `SELECT jobs.id, jobs.event_id, jobs.ticket_id
       FROM payment_jobs AS jobs
       JOIN events ON events.id = jobs.event_id
       WHERE jobs.status = 'pending' AND jobs.run_at <= now()
       ORDER BY jobs.run_at, jobs.id
       LIMIT 1
       FOR UPDATE OF events SKIP LOCKED`,
    );
    const candidate = candidateResult.rows[0];
    if (!candidate) return false;

    const ticketResult = await client.query<TicketStatusRow>(
      `SELECT id, status FROM tickets WHERE id = $1 FOR UPDATE`,
      [candidate.ticket_id],
    );
    const jobResult = await client.query<PaymentJobRow>(
      `SELECT id, approved, run_at, status
       FROM payment_jobs
       WHERE id = $1 AND status = 'pending' AND run_at <= now()
       FOR UPDATE`,
      [candidate.id],
    );
    const job = jobResult.rows[0];
    if (!job) return false;

    const ticket = ticketResult.rows[0];
    if (!ticket || ticket.status !== "pending") {
      await completeJob(client, job.id);
      return true;
    }

    await client.query(
      `UPDATE tickets
       SET status = CASE WHEN $2 THEN 'confirmed' ELSE 'declined' END,
           updated_at = now()
       WHERE id = $1 AND status = 'pending'`,
      [ticket.id, job.approved],
    );
    await completeJob(client, job.id);
    return true;
  });
}

export async function processDuePaymentJobs(maxJobs = 100): Promise<number> {
  if (!Number.isFinite(maxJobs) || maxJobs <= 0) return 0;
  const limit = Math.floor(maxJobs);
  let processed = 0;
  while (processed < limit) {
    if (!await processOneDuePaymentJob()) break;
    processed += 1;
  }
  return processed;
}

async function completeJob(client: import("pg").PoolClient, jobId: string): Promise<void> {
  await client.query(
    `UPDATE payment_jobs
     SET status = 'completed', completed_at = COALESCE(completed_at, now())
     WHERE id = $1 AND status = 'pending'`,
    [jobId],
  );
}

async function runWorker(): Promise<void> {
  let stopping = false;
  const stop = (): void => { stopping = true; };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  while (!stopping) {
    try {
      const processed = await processDuePaymentJobs(50);
      if (processed === 0) await sleep(500);
    } catch {
      console.error("Payment worker iteration failed");
      await sleep(1_000);
    }
  }
  await pool.end();
}

const invokedPath = process.argv[1];
if (invokedPath && import.meta.url === pathToFileURL(invokedPath).href) {
  void runWorker();
}
