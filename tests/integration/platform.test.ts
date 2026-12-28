import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { promisify } from "node:util";
import { NextRequest } from "next/server";
import { pool, query } from "../../src/lib/db.js";
import { DomainError } from "../../src/lib/errors.js";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "../../src/modules/auth/auth.service.js";
import { hashApiKey, hashSessionToken } from "../../src/modules/auth/security.js";
import { POST as register } from "../../src/app/api/auth/register/route.js";
import { POST as logout } from "../../src/app/api/auth/logout/route.js";
import { GET as getCurrentUser } from "../../src/app/api/auth/me/route.js";
import { cancelOwnedEvent, createEvent, getPublicEvent, publishEvent } from "../../src/modules/events/events.service.js";
import { processDuePaymentJobs, processOneDuePaymentJob } from "../../src/modules/payments/worker.js";
import { checkIn, getEventMetrics } from "../../src/modules/operations/operations.service.js";
import { purchaseTicket } from "../../src/modules/tickets/purchase.service.js";
import { CHECK_IN_MESSAGES } from "../../src/lib/domain.js";
import { createTestFixture } from "../helpers/test-fixtures.js";
import { POST as login } from "../../src/app/api/auth/login/route.js";
import { GET as listPublicEventsRoute } from "../../src/app/api/events/route.js";
import { GET as getPublicEventRoute } from "../../src/app/api/events/[eventId]/route.js";
import { POST as purchaseRoute } from "../../src/app/api/events/[eventId]/purchases/route.js";
import { GET as listParticipantTicketsRoute } from "../../src/app/api/me/tickets/route.js";
import {
  GET as listOrganizerEventsRoute,
  POST as createOrganizerEventRoute,
} from "../../src/app/api/organizer/events/route.js";
import { POST as publishOrganizerEventRoute } from "../../src/app/api/organizer/events/[eventId]/publish/route.js";
import {
  GET as getOrganizerEventRoute,
  PATCH as updateOrganizerEventRoute,
} from "../../src/app/api/organizer/events/[eventId]/route.js";
import { POST as cancelOrganizerEventRoute } from "../../src/app/api/organizer/events/[eventId]/cancel/route.js";
import { POST as organizerCheckInRoute } from "../../src/app/api/organizer/events/[eventId]/check-in/route.js";
import { GET as organizerMetricsRoute } from "../../src/app/api/organizer/events/[eventId]/metrics/route.js";
import { GET as listPartnerEventsRoute } from "../../src/app/api/partner/events/route.js";
import { POST as partnerPurchaseRoute } from "../../src/app/api/partner/events/[eventId]/purchases/route.js";
import { GET as getPartnerTicketRoute } from "../../src/app/api/partner/tickets/[ticketId]/route.js";

after(async () => {
  await pool.end();
});

function makeRequest(
  url: string,
  options: {
    method?: string;
    token?: string;
    apiKey?: string;
    contentType?: string;
    body?: unknown;
  } = {},
): NextRequest {
  const headers = new Headers();
  if (options.token) headers.set("cookie", `${SESSION_COOKIE_NAME}=${options.token}`);
  if (options.apiKey) headers.set("X-Api-Key", options.apiKey);
  if (options.body !== undefined) {
    headers.set("content-type", options.contentType ?? "application/json");
  } else if (options.contentType) {
    headers.set("content-type", options.contentType);
  }
  return new NextRequest(url, {
    method: options.method ?? "GET",
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  });
}

async function loginActor(actor: { email: string; password: string }): Promise<string> {
  const response = await login(makeRequest("http://localhost/api/auth/login", {
    method: "POST",
    body: { email: actor.email, password: actor.password },
  }));
  assert.equal(response.status, 200);
  const token = response.cookies.get(SESSION_COOKIE_NAME)?.value;
  assert.ok(token, "login should issue the session cookie");
  return token;
}

const eventBody = (name: string, capacity: number, priceCents = 5_000) => ({
  name,
  startsAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
  venue: "Espaço de integração",
  capacity,
  priceCents,
});

async function createPartnerApiKey(): Promise<{ id: string; value: string }> {
  const value = `test-partner-${randomUUID()}`;
  const result = await query<{ id: string }>(
    `INSERT INTO partner_api_keys (key_hash, label, active)
     VALUES ($1, 'integration test', true)
     RETURNING id`,
    [hashApiKey(value)],
  );
  return { id: result.rows[0]!.id, value };
}

const execFileAsync = promisify(execFile);

function makeMalformedPartnerRequest(
  url: string,
  apiKey: string,
  contentType = "application/json",
): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "X-Api-Key": apiKey, "content-type": contentType },
    body: "{",
  });
}

test("identity HTTP flows normalize registration, hash sessions, enforce expiry and logout idempotently", async () => {
  const email = `identity-${randomUUID()}@catraca.invalid`;
  const displayName = "  Participante de identidade  ";
  const password = `test-password-${randomUUID()}`;
  try {
    const extraRole = await register(makeRequest("http://localhost/api/auth/register", {
      method: "POST",
      body: { displayName, email, password, role: "organizer" },
    }));
    assert.equal(extraRole.status, 422);
    assert.deepEqual(await extraRole.json(), { error: "invalid_request" });

    const registration = await register(makeRequest("http://localhost/api/auth/register", {
      method: "POST",
      body: { displayName, email: `  ${email.toUpperCase()}  `, password },
    }));
    assert.equal(registration.status, 201);
    const registrationBody = await registration.json() as {
      principal: { id: string; email: string; displayName: string; role: string };
    };
    assert.deepEqual(registrationBody.principal, {
      id: registrationBody.principal.id,
      email,
      displayName: "Participante de identidade",
      role: "participant",
    });
    const registrationToken = registration.cookies.get(SESSION_COOKIE_NAME)?.value;
    assert.ok(registrationToken);
    const registrationCookie = registration.headers.get("set-cookie") ?? "";
    assert.match(registrationCookie, /;\s*HttpOnly(?:;|$)/i);
    assert.match(registrationCookie, /;\s*SameSite=Lax(?:;|$)/i);
    assert.match(registrationCookie, /;\s*Path=\/(?:;|$)/i);
    assert.match(registrationCookie, new RegExp(`;\\s*Max-Age=${SESSION_TTL_SECONDS}(?:;|$)`, "i"));
    assert.equal(/;\s*Secure(?:;|$)/i.test(registrationCookie), process.env.NODE_ENV === "production");

    const persistedUser = await query<{
      id: string; display_name: string; role: string; password_hash: string;
    }>(
      "SELECT id, display_name, role, password_hash FROM users WHERE email = $1",
      [email],
    );
    assert.equal(persistedUser.rows.length, 1);
    assert.equal(persistedUser.rows[0]?.display_name, "Participante de identidade");
    assert.equal(persistedUser.rows[0]?.role, "participant");
    assert.match(persistedUser.rows[0]?.password_hash ?? "", /^scrypt\$/);
    assert.equal(persistedUser.rows[0]?.password_hash.includes(password), false);

    const persistedSession = await query<{ token_hash: string; expires_at: Date }>(
      "SELECT token_hash, expires_at FROM sessions WHERE user_id = $1 AND token_hash = $2",
      [persistedUser.rows[0]!.id, hashSessionToken(registrationToken)],
    );
    assert.equal(persistedSession.rows.length, 1);
    assert.notEqual(persistedSession.rows[0]?.token_hash, registrationToken);
    const sessionLifetimeMs = Date.parse(String(persistedSession.rows[0]!.expires_at)) - Date.now();
    assert.ok(sessionLifetimeMs > 6 * 24 * 60 * 60 * 1_000);
    assert.ok(sessionLifetimeMs <= (SESSION_TTL_SECONDS + 5) * 1_000);

    const currentUser = await getCurrentUser(makeRequest("http://localhost/api/auth/me", {
      token: registrationToken,
    }));
    assert.equal(currentUser.status, 200);
    assert.deepEqual(await currentUser.json(), { principal: registrationBody.principal });
    const missingSession = await getCurrentUser(makeRequest("http://localhost/api/auth/me"));
    assert.equal(missingSession.status, 401);

    const duplicate = await register(makeRequest("http://localhost/api/auth/register", {
      method: "POST",
      body: { displayName, email, password },
    }));
    assert.equal(duplicate.status, 409);
    assert.deepEqual(await duplicate.json(), { error: "email_in_use" });

    const wrongPassword = await login(makeRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: { email, password: `wrong-${password}` },
    }));
    const unknownEmail = await login(makeRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: { email: `missing-${email}`, password },
    }));
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.deepEqual(await wrongPassword.json(), { error: "invalid_credentials" });
    assert.deepEqual(await unknownEmail.json(), { error: "invalid_credentials" });

    await query("UPDATE sessions SET expires_at = now() - interval '1 second' WHERE token_hash = $1", [
      hashSessionToken(registrationToken),
    ]);
    const expiredSession = await getCurrentUser(makeRequest("http://localhost/api/auth/me", {
      token: registrationToken,
    }));
    assert.equal(expiredSession.status, 401);

    const validLogin = await login(makeRequest("http://localhost/api/auth/login", {
      method: "POST",
      body: { email: ` ${email.toUpperCase()} `, password },
    }));
    assert.equal(validLogin.status, 200);
    const loginToken = validLogin.cookies.get(SESSION_COOKIE_NAME)?.value;
    assert.ok(loginToken);
    assert.notEqual(loginToken, registrationToken);

    const logoutResponse = await logout(makeRequest("http://localhost/api/auth/logout", {
      method: "POST",
      token: loginToken,
    }));
    assert.equal(logoutResponse.status, 204);
    assert.match(logoutResponse.headers.get("set-cookie") ?? "", /;\s*Max-Age=0(?:;|$)/i);
    const afterLogout = await getCurrentUser(makeRequest("http://localhost/api/auth/me", {
      token: loginToken,
    }));
    assert.equal(afterLogout.status, 401);
    const repeatedLogout = await logout(makeRequest("http://localhost/api/auth/logout", { method: "POST" }));
    assert.equal(repeatedLogout.status, 204);
  } finally {
    await query(
      "DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email = $1)",
      [email],
    );
    await query("DELETE FROM users WHERE email = $1", [email]);
  }
});

test("demo seed is repeatable and does not overwrite existing rows", async () => {
  const suffix = randomUUID();
  const emails = [
    `seed-organizer-one-${suffix}@catraca.invalid`,
    `seed-organizer-two-${suffix}@catraca.invalid`,
    `seed-participant-${suffix}@catraca.invalid`,
  ];
  const apiKeyValue = `seed-partner-${suffix}`;
  const seedEnvironment: NodeJS.ProcessEnv = {
    ...process.env,
    CATRACA_ENV: "test",
    NODE_ENV: "test",
    ORGANIZER_ONE_EMAIL: emails[0],
    ORGANIZER_TWO_EMAIL: emails[1],
    PARTICIPANT_EMAIL: emails[2],
    ORGANIZER_ONE_PASSWORD: `one-${suffix}`,
    ORGANIZER_TWO_PASSWORD: `two-${suffix}`,
    PARTICIPANT_PASSWORD: `participant-${suffix}`,
    PARTNER_API_KEY: apiKeyValue,
  };
  const runSeed = async () => execFileAsync(process.execPath, ["--import", "tsx", "scripts/seed.ts"], {
    cwd: process.cwd(),
    env: seedEnvironment,
    timeout: 30_000,
    maxBuffer: 1024 * 1024,
  });

  try {
    await runSeed();
    const seededUsers = await query<{ email: string; role: string; password_hash: string }>(
      "SELECT email, role, password_hash FROM users WHERE email = ANY($1::text[]) ORDER BY email",
      [emails],
    );
    assert.equal(seededUsers.rows.length, 3);
    assert.deepEqual(
      Object.fromEntries(seededUsers.rows.map(({ email, role }) => [email, role])),
      {
        [emails[0]!]: "organizer",
        [emails[1]!]: "organizer",
        [emails[2]!]: "participant",
      },
    );
    assert.ok(seededUsers.rows.every(({ password_hash }) => password_hash.startsWith("scrypt$")));

    await query(
      `UPDATE users SET display_name = 'preserved seed row', password_hash = 'sentinel-seed-hash'
       WHERE email = ANY($1::text[])`,
      [emails],
    );
    await query(
      `UPDATE partner_api_keys SET label = 'preserved seed key', active = false
       WHERE key_hash = $1`,
      [hashApiKey(apiKeyValue)],
    );
    await runSeed();

    const preservedUsers = await query<{
      email: string; role: string; display_name: string; password_hash: string;
    }>(
      `SELECT email, role, display_name, password_hash FROM users
       WHERE email = ANY($1::text[]) ORDER BY email`,
      [emails],
    );
    assert.equal(preservedUsers.rows.length, 3, "a repeated seed must not duplicate accounts");
    assert.ok(preservedUsers.rows.every(({ display_name, password_hash }) =>
      display_name === "preserved seed row" && password_hash === "sentinel-seed-hash"));
    const preservedKey = await query<{ label: string; active: boolean }>(
      "SELECT label, active FROM partner_api_keys WHERE key_hash = $1",
      [hashApiKey(apiKeyValue)],
    );
    assert.deepEqual(preservedKey.rows, [{ label: "preserved seed key", active: false }]);
  } finally {
    await query(
      "DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE email = ANY($1::text[]))",
      [emails],
    );
    await query("DELETE FROM users WHERE email = ANY($1::text[])", [emails]);
    await query("DELETE FROM partner_api_keys WHERE key_hash = $1", [hashApiKey(apiKeyValue)]);
  }
});

test("HTTP auth, event publishing and purchase preserve sold-out detail visibility without storing PAN", async () => {
  const fixture = await createTestFixture();
  try {
    const organizerToken = await loginActor(fixture.organizer);
    const participantToken = await loginActor(fixture.participant);

    const createdResponse = await createOrganizerEventRoute(makeRequest("http://localhost/api/organizer/events", {
      method: "POST",
      token: organizerToken,
      body: eventBody("HTTP purchase regression", 1),
    }));
    assert.equal(createdResponse.status, 201);
    const createdPayload = await createdResponse.json() as { event: { id: string; name: string } };
    const eventId = createdPayload.event.id;
    fixture.trackEvent(eventId);
    assert.equal(createdPayload.event.name, "HTTP purchase regression");
    const initialState = await query<{ status: string }>("SELECT status FROM events WHERE id = $1", [eventId]);
    assert.equal(initialState.rows[0]?.status, "draft");

    const draftPurchase = await purchaseRoute(
      makeRequest(`http://localhost/api/events/${eventId}/purchases`, {
        method: "POST",
        token: participantToken,
        body: { cardNumber: "4111111111110001" },
      }),
      { params: Promise.resolve({ eventId }) },
    );
    assert.equal(draftPurchase.status, 404);
    assert.deepEqual(await draftPurchase.json(), { error: "event_not_available" });

    const publishResponse = await publishOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${eventId}/publish`, {
        method: "POST",
        token: organizerToken,
      }),
      { params: Promise.resolve({ eventId }) },
    );
    assert.equal(publishResponse.status, 200);

    const purchaseResponse = await purchaseRoute(
      makeRequest(`http://localhost/api/events/${eventId}/purchases`, {
        method: "POST",
        token: participantToken,
        body: { cardNumber: "4111111111110001" },
      }),
      { params: Promise.resolve({ eventId }) },
    );
    assert.equal(purchaseResponse.status, 202);
    const purchase = await purchaseResponse.json() as { ticketId: string; status: string; priceCents: number };
    assert.equal(purchase.status, "pending");
    assert.equal(purchase.priceCents, 5_000);

    const publicListResponse = await listPublicEventsRoute();
    const publicList = await publicListResponse.json() as { events: Array<{ id: string }> };
    assert.equal(publicList.events.some((event) => event.id === eventId), false,
      "pending tickets must reserve the final public listing slot");

    const publicDetailResponse = await getPublicEventRoute(
      new Request(`http://localhost/api/events/${eventId}`),
      { params: Promise.resolve({ eventId }) },
    );
    assert.equal(publicDetailResponse.status, 200,
      "the event detail remains available even after the public listing sells out");
    const detail = await publicDetailResponse.json() as { event: { id: string } };
    assert.equal(detail.event.id, eventId);

    const secondPurchaseResponse = await purchaseRoute(
      makeRequest(`http://localhost/api/events/${eventId}/purchases`, {
        method: "POST",
        token: participantToken,
        body: { cardNumber: "4111111111110001" },
      }),
      { params: Promise.resolve({ eventId }) },
    );
    assert.equal(secondPurchaseResponse.status, 409);
    assert.deepEqual(await secondPurchaseResponse.json(), { error: "sold_out" });

    const stored = await query<{ ticket: Record<string, unknown>; job: Record<string, unknown> }>(
      `SELECT to_jsonb(t) AS ticket, to_jsonb(j) AS job
       FROM tickets t JOIN payment_jobs j ON j.ticket_id = t.id
       WHERE t.id = $1`,
      [purchase.ticketId],
    );
    const persistedText = JSON.stringify(stored.rows[0]);
    assert.equal(persistedText.includes("4111111111110001"), false,
      "the full card number must not appear in persisted ticket or payment job fields");

    const otherOrganizer = await fixture.createOrganizer();
    const otherOrganizerToken = await loginActor(otherOrganizer);
    const unauthorizedDetail = await getOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${eventId}`, { token: otherOrganizerToken }),
      { params: Promise.resolve({ eventId }) },
    );
    assert.equal(unauthorizedDetail.status, 404, "organizer event details are scoped to the owner");
  } finally {
    await fixture.cleanup();
  }
});

test("payment worker transitions approved and declined tickets and listing counts occupied states", async () => {
  const fixture = await createTestFixture();
  try {
    const event = await fixture.createPublishedEvent({ capacity: 3, name: "Payment state regression" });
    const purchases = await Promise.all(["0001", "0002", "0005"].map((suffix) => purchaseTicket({
      eventId: event.id,
      purchaser: {
        participantId: fixture.participant.id,
        participantName: fixture.participant.displayName,
        participantEmail: fixture.participant.email,
      },
      cardNumber: `411111111111${suffix}`,
    })));
    assert.equal(purchases.length, 3);

    await query("UPDATE payment_jobs SET run_at = now() - interval '1 second' WHERE event_id = $1", [event.id]);
    assert.equal(await processDuePaymentJobs(3), 3);

    const statuses = await query<{ status: string; count: string }>(
      `SELECT status, count(*)::text AS count
       FROM tickets WHERE event_id = $1 GROUP BY status`,
      [event.id],
    );
    const countByStatus = Object.fromEntries(statuses.rows.map((row) => [row.status, Number(row.count)]));
    assert.equal(countByStatus.confirmed, 1);
    assert.equal(countByStatus.declined, 2);

    const publicEvents = await getPublicEvent(event.id);
    assert.ok(publicEvents, "declined tickets release seats while confirmed tickets remain occupied");
    const occupiedPending = await fixture.insertTicket({ eventId: event.id, status: "pending" });
    assert.ok(occupiedPending.id);
    assert.equal((await getPublicEvent(event.id))?.id, event.id, "the event detail stays addressable");
    const publicList = await listPublicEventsRoute();
    const listed = await publicList.json() as { events: Array<{ id: string }> };
    assert.equal(listed.events.some((entry) => entry.id === event.id), true,
      "confirmed plus pending occupancy is below capacity after declined tickets release their seats");

    await fixture.insertTicket({ eventId: event.id, status: "confirmed" });
    const afterCapacityReached = await listPublicEventsRoute();
    const afterCapacityList = await afterCapacityReached.json() as { events: Array<{ id: string }> };
    assert.equal(afterCapacityList.events.some((entry) => entry.id === event.id), false,
      "both pending and confirmed tickets consume public availability");
  } finally {
    await fixture.cleanup();
  }
});

test("payment worker enforces maxJobs and claims each due job once under concurrency", async () => {
  const fixture = await createTestFixture();
  try {
    const limitedEvent = await fixture.createPublishedEvent({ capacity: 2, name: "Worker max jobs" });
    const limitedTickets = await Promise.all([
      fixture.insertTicket({ eventId: limitedEvent.id, status: "pending" }),
      fixture.insertTicket({ eventId: limitedEvent.id, status: "pending" }),
    ]);
    await Promise.all(limitedTickets.map((ticket) => fixture.insertPaymentJob({
      eventId: limitedEvent.id,
      ticketId: ticket.id,
      approved: true,
      runAt: new Date(Date.now() - 60_000),
    })));

    assert.equal(await processDuePaymentJobs(0), 0);
    assert.equal(await processDuePaymentJobs(1), 1, "the worker must honor the requested batch limit");
    const completedAfterLimit = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM payment_jobs WHERE event_id = $1 AND status = 'completed'",
      [limitedEvent.id],
    );
    assert.equal(Number(completedAfterLimit.rows[0]?.count), 1);
    assert.equal(await processDuePaymentJobs(1), 1,
      "the remaining due job should be drained before testing the isolated single-job claim");
    const completedAfterDrain = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM payment_jobs WHERE event_id = $1 AND status = 'completed'",
      [limitedEvent.id],
    );
    assert.equal(Number(completedAfterDrain.rows[0]?.count), 2);

    const concurrentEvent = await fixture.createPublishedEvent({ capacity: 1, name: "Worker single claim" });
    const concurrentTicket = await fixture.insertTicket({ eventId: concurrentEvent.id, status: "pending" });
    const concurrentJob = await fixture.insertPaymentJob({
      eventId: concurrentEvent.id,
      ticketId: concurrentTicket.id,
      approved: true,
      runAt: new Date(Date.now() - 60_000),
    });
    const claims = await Promise.all([processOneDuePaymentJob(), processOneDuePaymentJob()]);
    assert.equal(claims.filter(Boolean).length, 1, "exactly one concurrent worker consumes the single job");
    const storedJob = await query<{ status: string; completed_at: Date | null }>(
      "SELECT status, completed_at FROM payment_jobs WHERE id = $1",
      [concurrentJob],
    );
    assert.equal(storedJob.rows[0]?.status, "completed");
    assert.ok(storedJob.rows[0]?.completed_at);
    const storedTicket = await query<{ status: string }>(
      "SELECT status FROM tickets WHERE id = $1",
      [concurrentTicket.id],
    );
    assert.equal(storedTicket.rows[0]?.status, "confirmed");
  } finally {
    await fixture.cleanup();
  }
});

test("payment worker skips a locked older event and processes it after release", async () => {
  const fixture = await createTestFixture();
  const blocker = await pool.connect();
  let transactionOpen = false;
  try {
    const olderEvent = await fixture.createPublishedEvent({ capacity: 1, name: "Worker older event" });
    const newerEvent = await fixture.createPublishedEvent({ capacity: 1, name: "Worker next event" });
    const olderTicket = await fixture.insertTicket({ eventId: olderEvent.id, status: "pending" });
    const newerTicket = await fixture.insertTicket({ eventId: newerEvent.id, status: "pending" });
    const base = Date.now();
    await fixture.insertPaymentJob({
      eventId: olderEvent.id,
      ticketId: olderTicket.id,
      approved: true,
      runAt: new Date(base - 120_000),
    });
    await fixture.insertPaymentJob({
      eventId: newerEvent.id,
      ticketId: newerTicket.id,
      approved: true,
      runAt: new Date(base - 60_000),
    });

    await blocker.query("BEGIN");
    transactionOpen = true;
    await blocker.query("SELECT id FROM events WHERE id = $1 FOR UPDATE", [olderEvent.id]);

    assert.equal(await processOneDuePaymentJob(), true,
      "SKIP LOCKED should move to the next due event instead of waiting on the oldest one");
    const afterSkip = await query<{ id: string; status: string }>(
      "SELECT id, status FROM tickets WHERE id = ANY($1::uuid[])",
      [[olderTicket.id, newerTicket.id]],
    );
    const statusAfterSkip = new Map(afterSkip.rows.map(({ id, status }) => [id, status]));
    assert.equal(statusAfterSkip.get(olderTicket.id), "pending");
    assert.equal(statusAfterSkip.get(newerTicket.id), "confirmed");

    await blocker.query("COMMIT");
    transactionOpen = false;
    assert.equal(await processOneDuePaymentJob(), true,
      "the formerly locked job should be processed after the event lock is released");
    const afterRelease = await query<{ status: string }>(
      "SELECT status FROM tickets WHERE id = $1",
      [olderTicket.id],
    );
    assert.equal(afterRelease.rows[0]?.status, "confirmed");
  } finally {
    if (transactionOpen) await blocker.query("ROLLBACK");
    blocker.release();
    await fixture.cleanup();
  }
});

test("cancellation racing a due worker is atomic, ordered and idempotent", async () => {
  const fixture = await createTestFixture();
  try {
    const event = await fixture.createPublishedEvent({ capacity: 3, name: "Cancellation race regression" });
    const ordinaryPending = await fixture.insertTicket({ eventId: event.id, status: "pending" });
    const confirmed = await fixture.insertTicket({ eventId: event.id, status: "confirmed" });
    const workerPending = await fixture.insertTicket({ eventId: event.id, status: "pending" });
    const jobId = await fixture.insertPaymentJob({
      eventId: event.id,
      ticketId: workerPending.id,
      approved: true,
      runAt: new Date(Date.now() - 1_000),
    });

    const outcomes = await Promise.allSettled([
      cancelOwnedEvent(fixture.organizer.id, event.id),
      processOneDuePaymentJob(),
    ]);
    assert.ok(outcomes.every((outcome) => outcome.status === "fulfilled"));

    const ticketStatuses = await query<{ id: string; status: string }>(
      "SELECT id, status FROM tickets WHERE event_id = $1",
      [event.id],
    );
    const statusByTicketId = new Map(ticketStatuses.rows.map(({ id, status }) => [id, status]));
    assert.equal(statusByTicketId.get(ordinaryPending.id), "cancelled");
    assert.equal(statusByTicketId.get(confirmed.id), "refunded");
    assert.ok(["cancelled", "refunded"].includes(statusByTicketId.get(workerPending.id) ?? ""),
      "a racing payment may complete first and then be refunded, or cancellation may win first");

    const job = await query<{ status: string; completed_at: Date | null }>(
      "SELECT status, completed_at FROM payment_jobs WHERE id = $1",
      [jobId],
    );
    assert.equal(job.rows[0]?.status, "completed");
    assert.ok(job.rows[0]?.completed_at);
    assert.equal(await processOneDuePaymentJob(), false, "completed jobs cannot be applied again");

    await cancelOwnedEvent(fixture.organizer.id, event.id);
    const metrics = await getEventMetrics(fixture.organizer.id, event.id);
    assert.equal(metrics.available, 0);
    assert.equal(metrics.byStatus.pending, 0);
    assert.equal(metrics.byStatus.confirmed, 0);
    assert.equal(metrics.byStatus.cancelled, statusByTicketId.get(workerPending.id) === "cancelled" ? 2 : 1);
    assert.equal(metrics.byStatus.refunded, statusByTicketId.get(workerPending.id) === "refunded" ? 2 : 1);
  } finally {
    await fixture.cleanup();
  }
});

test("concurrent check-in is unique, preserves ticket status and metrics are organizer-scoped", async () => {
  const fixture = await createTestFixture();
  try {
    const event = await fixture.createPublishedEvent({ capacity: 3, name: "Check-in metrics regression" });
    const confirmed = await fixture.insertTicket({ eventId: event.id, status: "confirmed", priceCents: 7_500 });
    await fixture.insertTicket({ eventId: event.id, status: "pending" });

    const results = await Promise.all([
      checkIn({ organizerId: fixture.organizer.id, eventId: event.id, ticketCode: confirmed.ticketCode }),
      checkIn({ organizerId: fixture.organizer.id, eventId: event.id, ticketCode: confirmed.ticketCode }),
    ]);
    assert.deepEqual(results.sort(), [CHECK_IN_MESSAGES.accepted, CHECK_IN_MESSAGES.used].sort());

    const checkIns = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM check_ins WHERE event_id = $1",
      [event.id],
    );
    assert.equal(Number(checkIns.rows[0]?.count), 1);
    const ticket = await query<{ status: string }>("SELECT status FROM tickets WHERE id = $1", [confirmed.id]);
    assert.equal(ticket.rows[0]?.status, "confirmed", "check-in does not change ticket status");

    const metrics = await getEventMetrics(fixture.organizer.id, event.id);
    assert.equal(metrics.capacity, 3);
    assert.equal(metrics.occupied, 2);
    assert.equal(metrics.available, 1);
    assert.equal(metrics.byStatus.confirmed, 1);
    assert.equal(metrics.byStatus.pending, 1);
    assert.equal(metrics.checkIns, 1);
    assert.equal(metrics.grossRevenueCents, 7_500);
    assert.equal(metrics.refundsCents, 0);
    assert.equal(metrics.netRevenueCents, 7_500);

    const otherOrganizer = await fixture.createOrganizer();
    await assert.rejects(
      getEventMetrics(otherOrganizer.id, event.id),
      (error: unknown) => error instanceof DomainError && error.code === "not_found",
    );
    await assert.rejects(
      checkIn({ organizerId: otherOrganizer.id, eventId: event.id, ticketCode: confirmed.ticketCode }),
      (error: unknown) => error instanceof DomainError && error.code === "not_found",
    );
  } finally {
    await fixture.cleanup();
  }
});

test("partner HTTP flow shares inventory with web and exposes only the ticket projection", async () => {
  const fixture = await createTestFixture();
  const apiKey = await createPartnerApiKey();
  try {
    const event = await fixture.createPublishedEvent({ capacity: 3, priceCents: 4_400 });
    const occupiedPending = await fixture.insertTicket({ eventId: event.id, status: "pending" });
    const releasedDeclined = await fixture.insertTicket({ eventId: event.id, status: "declined" });
    const soldOut = await fixture.createPublishedEvent({ capacity: 1, name: "Partner sold out" });
    await fixture.insertTicket({ eventId: soldOut.id, status: "confirmed" });

    const unauthorized = await listPartnerEventsRoute(makeRequest("http://localhost/api/partner/events"));
    assert.equal(unauthorized.status, 401);

    const listResponse = await listPartnerEventsRoute(makeRequest("http://localhost/api/partner/events", {
      apiKey: apiKey.value,
    }));
    assert.equal(listResponse.status, 200);
    const events = await listResponse.json() as Array<Record<string, unknown>>;
    assert.ok(Array.isArray(events), "partner event list is a JSON array at the root");
    const eventSummary = events.find((entry) => entry.id === event.id);
    assert.ok(eventSummary);
    assert.deepEqual(Object.keys(eventSummary).sort(), [
      "id", "name", "startsAt", "priceCents", "availableSeats",
    ].sort());
    assert.equal(eventSummary.availableSeats, 2, "pending occupies a slot while declined releases one");
    assert.equal(eventSummary.priceCents, 4_400);
    const soldOutSummary = events.find((entry) => entry.id === soldOut.id);
    assert.ok(soldOutSummary, "sold-out published events remain in partner listings");
    assert.equal(soldOutSummary.availableSeats, 0);
    assert.ok(releasedDeclined.id);

    const badKeyAndMalformedRequest = await partnerPurchaseRoute(
      makeMalformedPartnerRequest(
        "http://localhost/api/partner/events/not-a-uuid/purchases",
        "invalid-key",
        "text/plain",
      ),
      { params: Promise.resolve({ eventId: "not-a-uuid" }) },
    );
    assert.equal(badKeyAndMalformedRequest.status, 401,
      "API-key validation precedes content-type, JSON parsing and route-ID validation");

    const invalidBody = await partnerPurchaseRoute(
      makeMalformedPartnerRequest(`http://localhost/api/partner/events/${event.id}/purchases`, apiKey.value),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(invalidBody.status, 422);
    assert.deepEqual(await invalidBody.json(), { error: "invalid_request" });

    const ticketCountBeforeWrongContentType = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM tickets WHERE event_id = $1",
      [event.id],
    );
    const wrongContentType = await partnerPurchaseRoute(
      makeRequest(`http://localhost/api/partner/events/${event.id}/purchases`, {
        method: "POST",
        apiKey: apiKey.value,
        contentType: "text/plain",
        body: {
          buyerEmail: "wrong-content-type@example.invalid",
          cardNumber: "4111111111110001",
        },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(wrongContentType.status, 415);
    assert.deepEqual(await wrongContentType.json(), { error: "unsupported_media_type" });
    const ticketCountAfterWrongContentType = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM tickets WHERE event_id = $1",
      [event.id],
    );
    assert.equal(
      ticketCountAfterWrongContentType.rows[0]?.count,
      ticketCountBeforeWrongContentType.rows[0]?.count,
      "a request with unsupported content type must not create a ticket",
    );

    const extraPartnerField = await partnerPurchaseRoute(
      makeRequest(`http://localhost/api/partner/events/${event.id}/purchases`, {
        method: "POST",
        apiKey: apiKey.value,
        body: {
          buyerEmail: "partner-buyer@example.invalid",
          cardNumber: "4111111111110001",
          participantName: "Not part of the partner contract",
        },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(extraPartnerField.status, 422, "the partner purchase body rejects fields outside its contract");
    assert.deepEqual(await extraPartnerField.json(), { error: "invalid_request" });

    const invalidPartnerBodies: Array<{ description: string; body: Record<string, string> }> = [
      { description: "missing buyer email", body: { cardNumber: "4111111111110001" } },
      { description: "malformed buyer email", body: { buyerEmail: "not-an-email", cardNumber: "4111111111110001" } },
      { description: "card number is not 16 digits", body: { buyerEmail: "buyer@example.invalid", cardNumber: "411111111111001" } },
    ];
    for (const invalid of invalidPartnerBodies) {
      const response = await partnerPurchaseRoute(
        makeRequest(`http://localhost/api/partner/events/${event.id}/purchases`, {
          method: "POST",
          apiKey: apiKey.value,
          body: invalid.body,
        }),
        { params: Promise.resolve({ eventId: event.id }) },
      );
      assert.equal(response.status, 422, invalid.description);
      assert.deepEqual(await response.json(), { error: "invalid_request" });
    }

    const draftEvent = await createEvent(fixture.organizer.id, eventBody("Partner draft unavailable", 2));
    fixture.trackEvent(draftEvent.id);
    const pastEvent = await fixture.createPublishedEvent({ name: "Partner past unavailable" });
    await query("UPDATE events SET starts_at = now() - interval '1 second' WHERE id = $1", [pastEvent.id]);
    const cancelledEvent = await fixture.createPublishedEvent({ name: "Partner cancelled unavailable" });
    await cancelOwnedEvent(fixture.organizer.id, cancelledEvent.id);

    const unavailableEventIds = [randomUUID(), draftEvent.id, pastEvent.id, cancelledEvent.id];
    for (const unavailableEventId of unavailableEventIds) {
      const unavailablePurchase = await partnerPurchaseRoute(
        makeRequest(`http://localhost/api/partner/events/${unavailableEventId}/purchases`, {
          method: "POST",
          apiKey: apiKey.value,
          body: {
            buyerEmail: "unavailable-buyer@example.invalid",
            cardNumber: "4111111111110001",
          },
        }),
        { params: Promise.resolve({ eventId: unavailableEventId }) },
      );
      assert.equal(unavailablePurchase.status, 404, `unavailable event ${unavailableEventId}`);
      assert.deepEqual(await unavailablePurchase.json(), { error: "event_not_available" });
    }

    const partnerPurchaseResponse = await partnerPurchaseRoute(
      makeRequest(`http://localhost/api/partner/events/${event.id}/purchases`, {
        method: "POST",
        apiKey: apiKey.value,
        contentType: "application/json; charset=utf-8",
        body: {
          buyerEmail: "partner-buyer@example.invalid",
          cardNumber: "4111111111110001",
        },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(partnerPurchaseResponse.status, 202);
    const partnerPurchase = await partnerPurchaseResponse.json() as {
      ticketId: string; code: string; status: string;
    };
    assert.deepEqual(Object.keys(partnerPurchase).sort(), ["ticketId", "code", "status"].sort());
    assert.equal(partnerPurchase.status, "pending");
    assert.ok(partnerPurchase.ticketId);
    assert.ok(partnerPurchase.code);
    const persistedPartnerPurchase = await query<{
      ticket: Record<string, unknown>;
      job: Record<string, unknown>;
    }>(
      `SELECT to_jsonb(t) AS ticket, to_jsonb(j) AS job
       FROM tickets t JOIN payment_jobs j ON j.ticket_id = t.id
       WHERE t.id = $1`,
      [partnerPurchase.ticketId],
    );
    assert.equal(persistedPartnerPurchase.rows.length, 1);
    assert.equal(JSON.stringify(persistedPartnerPurchase.rows[0]).includes("4111111111110001"), false,
      "the full card number must not appear in persisted partner ticket or payment job fields");
    const anonymousPartnerTicket = await query<{
      participant_id: string | null;
      participant_name: string | null;
      participant_email: string;
    }>(
      `SELECT participant_id, participant_name, participant_email FROM tickets WHERE id = $1`,
      [partnerPurchase.ticketId],
    );
    assert.equal(anonymousPartnerTicket.rows[0]?.participant_id, null);
    assert.equal(anonymousPartnerTicket.rows[0]?.participant_name, null);
    assert.equal(anonymousPartnerTicket.rows[0]?.participant_email, "partner-buyer@example.invalid");

    const webToken = await loginActor(fixture.participant);
    const webPurchaseResponse = await purchaseRoute(
      makeRequest(`http://localhost/api/events/${event.id}/purchases`, {
        method: "POST",
        token: webToken,
        body: { cardNumber: "4111111111110001" },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(webPurchaseResponse.status, 202,
      "partner and web purchases reserve capacity through the same domain service");
    const webPurchase = await webPurchaseResponse.json() as {
      ticketId: string; ticketCode: string; status: string; priceCents: number;
    };
    assert.equal(webPurchase.priceCents, 4_400);
    assert.notEqual(webPurchase.ticketCode, partnerPurchase.code,
      "ticket codes are unique across purchase channels");

    const overflowPurchase = await partnerPurchaseRoute(
      makeRequest(`http://localhost/api/partner/events/${event.id}/purchases`, {
        method: "POST",
        apiKey: apiKey.value,
        body: {
          buyerEmail: "sold-out@example.invalid",
          cardNumber: "4111111111110001",
        },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(overflowPurchase.status, 409);
    assert.deepEqual(await overflowPurchase.json(), { error: "sold_out" });

    const unauthorizedPartnerTicket = await getPartnerTicketRoute(
      makeRequest(`http://localhost/api/partner/tickets/${partnerPurchase.ticketId}`),
      { params: Promise.resolve({ ticketId: partnerPurchase.ticketId }) },
    );
    assert.equal(unauthorizedPartnerTicket.status, 401);
    const partnerTicketBeforeWorker = await getPartnerTicketRoute(
      makeRequest(`http://localhost/api/partner/tickets/${partnerPurchase.ticketId}`, { apiKey: apiKey.value }),
      { params: Promise.resolve({ ticketId: partnerPurchase.ticketId }) },
    );
    assert.equal(partnerTicketBeforeWorker.status, 200);
    const projectedTicket = await partnerTicketBeforeWorker.json() as Record<string, unknown>;
    assert.deepEqual(Object.keys(projectedTicket).sort(), [
      "ticketId", "code", "eventId", "status", "checkedIn",
    ].sort());
    assert.equal(projectedTicket.status, "pending");
    assert.equal(projectedTicket.checkedIn, false);

    const missingTicketId = randomUUID();
    const missingPartnerTicket = await getPartnerTicketRoute(
      makeRequest(`http://localhost/api/partner/tickets/${missingTicketId}`, { apiKey: apiKey.value }),
      { params: Promise.resolve({ ticketId: missingTicketId }) },
    );
    assert.equal(missingPartnerTicket.status, 404);
    assert.deepEqual(await missingPartnerTicket.json(), { error: "ticket_not_found" });

    const otherParticipant = await fixture.createParticipant();
    const otherParticipantEvent = await fixture.createPublishedEvent({
      capacity: 1,
      name: "Partner participant isolation",
    });
    const otherParticipantTicket = await fixture.insertTicket({
      eventId: otherParticipantEvent.id,
      status: "confirmed",
      participantId: otherParticipant.id,
    });
    const myTicketsResponse = await listParticipantTicketsRoute(
      makeRequest("http://localhost/api/me/tickets", { token: webToken }),
    );
    assert.equal(myTicketsResponse.status, 200);
    const myTickets = await myTicketsResponse.json() as { tickets: Array<{ id: string; participantId: string }> };
    assert.ok(myTickets.tickets.some((ticket) => ticket.id === webPurchase.ticketId));
    assert.equal(myTickets.tickets.some((ticket) => ticket.id === partnerPurchase.ticketId), false,
      "partner purchases without a participant principal are not exposed in participant listings");
    assert.equal(myTickets.tickets.some((ticket) => ticket.id === otherParticipantTicket.id), false,
      "participant ticket listing excludes tickets owned by another participant");

    await query(
      `UPDATE payment_jobs SET run_at = now() - interval '1 second'
       WHERE ticket_id = ANY($1::uuid[])`,
      [[partnerPurchase.ticketId, webPurchase.ticketId]],
    );
    assert.equal(await processDuePaymentJobs(2), 2);
    const partnerTicketAfterWorker = await getPartnerTicketRoute(
      makeRequest(`http://localhost/api/partner/tickets/${partnerPurchase.ticketId}`, { apiKey: apiKey.value }),
      { params: Promise.resolve({ ticketId: partnerPurchase.ticketId }) },
    );
    assert.equal(partnerTicketAfterWorker.status, 200);
    const updatedTicket = await partnerTicketAfterWorker.json() as { status: string; checkedIn: boolean };
    assert.equal(updatedTicket.status, "confirmed");
    assert.equal(updatedTicket.checkedIn, false,
      "worker updates status without changing the check-in projection");

    const organizerToken = await loginActor(fixture.organizer);
    const partnerMetricsResponse = await organizerMetricsRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/metrics`, { token: organizerToken }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(partnerMetricsResponse.status, 200);
    const partnerMetrics = await partnerMetricsResponse.json() as {
      capacity: number; occupied: number; available: number; grossRevenueCents: number;
    };
    assert.equal(partnerMetrics.capacity, 3);
    assert.equal(partnerMetrics.occupied, 3);
    assert.equal(partnerMetrics.available, 0);
    assert.equal(partnerMetrics.grossRevenueCents, 8_800);

    const partnerTicketCheckIn = await organizerCheckInRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/check-in`, {
        method: "POST",
        token: organizerToken,
        body: { ticketCode: partnerPurchase.code },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.deepEqual(await partnerTicketCheckIn.json(), { message: CHECK_IN_MESSAGES.accepted });

    const cancelPartnerEvent = await cancelOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/cancel`, {
        method: "POST",
        token: organizerToken,
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(cancelPartnerEvent.status, 200);
    const partnerTicketAfterCancel = await getPartnerTicketRoute(
      makeRequest(`http://localhost/api/partner/tickets/${partnerPurchase.ticketId}`, { apiKey: apiKey.value }),
      { params: Promise.resolve({ ticketId: partnerPurchase.ticketId }) },
    );
    assert.equal(partnerTicketAfterCancel.status, 200);
    const cancelledPartnerTicket = await partnerTicketAfterCancel.json() as { status: string; checkedIn: boolean };
    assert.equal(cancelledPartnerTicket.status, "refunded");
    assert.equal(cancelledPartnerTicket.checkedIn, true,
      "check-in remains a separate fact while cancellation changes ticket status");
    assert.ok(occupiedPending.id);
  } finally {
    await query("DELETE FROM partner_api_keys WHERE id = $1", [apiKey.id]);
    await fixture.cleanup();
  }
});

test("organizer event HTTP flows validate capacity, preserve snapshots and cancel before worker", async () => {
  const fixture = await createTestFixture();
  try {
    const organizerToken = await loginActor(fixture.organizer);
    const participantToken = await loginActor(fixture.participant);
    const event = await fixture.createPublishedEvent({ capacity: 4, priceCents: 5_000 });
    const pending = await fixture.insertTicket({ eventId: event.id, status: "pending", priceCents: 5_000 });
    const confirmed = await fixture.insertTicket({ eventId: event.id, status: "confirmed", priceCents: 5_000 });
    const otherOrganizer = await fixture.createOrganizer();
    const otherOrganizerToken = await loginActor(otherOrganizer);
    const otherOrganizerEvent = await createEvent(
      otherOrganizer.id,
      eventBody("Other organizer event", 3),
    );
    fixture.trackEvent(otherOrganizerEvent.id);
    await publishEvent(otherOrganizer.id, otherOrganizerEvent.id);

    const noAuthOrganizerList = await listOrganizerEventsRoute(
      makeRequest("http://localhost/api/organizer/events"),
    );
    assert.equal(noAuthOrganizerList.status, 401);
    assert.deepEqual(await noAuthOrganizerList.json(), { error: "unauthorized" });
    const participantOrganizerList = await listOrganizerEventsRoute(
      makeRequest("http://localhost/api/organizer/events", { token: participantToken }),
    );
    assert.equal(participantOrganizerList.status, 403);
    assert.deepEqual(await participantOrganizerList.json(), { error: "forbidden" });

    const organizerList = await listOrganizerEventsRoute(
      makeRequest("http://localhost/api/organizer/events", { token: organizerToken }),
    );
    assert.equal(organizerList.status, 200);
    const organizerListBody = await organizerList.json() as { events: Array<{ id: string }> };
    assert.ok(organizerListBody.events.some(({ id }) => id === event.id));
    assert.ok(!organizerListBody.events.some(({ id }) => id === otherOrganizerEvent.id),
      "organizer collection must not disclose another organizer's event");

    const otherOrganizerList = await listOrganizerEventsRoute(
      makeRequest("http://localhost/api/organizer/events", { token: otherOrganizerToken }),
    );
    assert.equal(otherOrganizerList.status, 200);
    const otherOrganizerListBody = await otherOrganizerList.json() as { events: Array<{ id: string }> };
    assert.ok(otherOrganizerListBody.events.some(({ id }) => id === otherOrganizerEvent.id));
    assert.ok(!otherOrganizerListBody.events.some(({ id }) => id === event.id),
      "each organizer collection must contain only events owned by that organizer");

    const invalidEventBodies = [
      { ...eventBody("Invalid name", 2), name: "  " },
      { ...eventBody("Invalid date", 2), startsAt: new Date(Date.now() - 1_000).toISOString() },
      { ...eventBody("Invalid venue", 2), venue: "  " },
      { ...eventBody("Invalid capacity", 2), capacity: 0 },
      { ...eventBody("Fractional capacity", 2), capacity: 1.5 },
      { ...eventBody("Invalid price", 2), priceCents: 0 },
    ];
    for (const body of invalidEventBodies) {
      const invalidCreate = await createOrganizerEventRoute(makeRequest("http://localhost/api/organizer/events", {
        method: "POST",
        token: organizerToken,
        body,
      }));
      assert.equal(invalidCreate.status, 422);
      assert.deepEqual(await invalidCreate.json(), { error: "invalid_request" });
    }

    const belowOccupied = await updateOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}`, {
        method: "PATCH",
        token: organizerToken,
        body: eventBody("Capacity too low", 1, 7_600),
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(belowOccupied.status, 409);
    assert.deepEqual(await belowOccupied.json(), { error: "capacity_below_occupied" });

    const updated = await updateOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}`, {
        method: "PATCH",
        token: organizerToken,
        body: eventBody("Price changed", 4, 7_600),
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(updated.status, 200);
    const storedPrices = await query<{ id: string; price_cents: number }>(
      "SELECT id, price_cents FROM tickets WHERE id = ANY($1::uuid[])",
      [[pending.id, confirmed.id]],
    );
    assert.deepEqual(storedPrices.rows.map((row) => Number(row.price_cents)).sort(), [5_000, 5_000],
      "repricing an event does not mutate existing ticket price snapshots");

    const unauthorizedEventName = `Unauthorized event ${randomUUID()}`;
    const participantCannotCreateEvent = await createOrganizerEventRoute(makeRequest(
      "http://localhost/api/organizer/events",
      { method: "POST", token: participantToken, body: eventBody(unauthorizedEventName, 2) },
    ));
    assert.equal(participantCannotCreateEvent.status, 403);

    const draftForUnauthorizedPublish = await createEvent(
      fixture.organizer.id,
      eventBody("Participant cannot publish", 2),
    );
    fixture.trackEvent(draftForUnauthorizedPublish.id);
    const participantCannotPublishEvent = await publishOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${draftForUnauthorizedPublish.id}/publish`, {
        method: "POST", token: participantToken,
      }),
      { params: Promise.resolve({ eventId: draftForUnauthorizedPublish.id }) },
    );
    assert.equal(participantCannotPublishEvent.status, 403);

    const participantCannotUpdateEvent = await updateOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}`, {
        method: "PATCH", token: participantToken,
        body: eventBody("Unauthorized update", 3, 9_900),
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(participantCannotUpdateEvent.status, 403);

    const participantCannotCancelEvent = await cancelOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/cancel`, {
        method: "POST", token: participantToken,
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(participantCannotCancelEvent.status, 403);

    const participantCannotCheckIn = await organizerCheckInRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/check-in`, {
        method: "POST", token: participantToken, body: { ticketCode: confirmed.ticketCode },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(participantCannotCheckIn.status, 403);

    const otherOrganizerCannotUpdateEvent = await updateOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}`, {
        method: "PATCH", token: otherOrganizerToken,
        body: eventBody("Cross-organizer update", 3, 9_900),
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(otherOrganizerCannotUpdateEvent.status, 404);
    assert.deepEqual(await otherOrganizerCannotUpdateEvent.json(), { error: "not_found" });

    const otherOrganizerCannotPublishEvent = await publishOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/publish`, {
        method: "POST", token: otherOrganizerToken,
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(otherOrganizerCannotPublishEvent.status, 404);
    assert.deepEqual(await otherOrganizerCannotPublishEvent.json(), { error: "not_found" });

    const otherOrganizerCannotCancelEvent = await cancelOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/cancel`, {
        method: "POST", token: otherOrganizerToken,
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(otherOrganizerCannotCancelEvent.status, 404);
    assert.deepEqual(await otherOrganizerCannotCancelEvent.json(), { error: "not_found" });

    const otherOrganizerCannotCheckIn = await organizerCheckInRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/check-in`, {
        method: "POST", token: otherOrganizerToken, body: { ticketCode: confirmed.ticketCode },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(otherOrganizerCannotCheckIn.status, 404);
    assert.deepEqual(await otherOrganizerCannotCheckIn.json(), { error: "not_found" });

    const unchangedEvent = await query<{
      name: string; status: string; capacity: number; price_cents: number;
    }>("SELECT name, status, capacity, price_cents FROM events WHERE id = $1", [event.id]);
    assert.deepEqual({
      ...unchangedEvent.rows[0],
      capacity: Number(unchangedEvent.rows[0]?.capacity),
      price_cents: Number(unchangedEvent.rows[0]?.price_cents),
    }, { name: "Price changed", status: "published", capacity: 4, price_cents: 7_600 },
    "forbidden update and cancellation requests do not mutate the owner's event");
    const unchangedDraft = await query<{ status: string }>(
      "SELECT status FROM events WHERE id = $1", [draftForUnauthorizedPublish.id],
    );
    assert.equal(unchangedDraft.rows[0]?.status, "draft",
      "a forbidden publish request leaves the draft unpublished");
    const unauthorizedEvent = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM events WHERE name = $1", [unauthorizedEventName],
    );
    assert.equal(Number(unauthorizedEvent.rows[0]?.count), 0,
      "a forbidden create request does not insert an event");
    const unchangedTickets = await query<{ status: string }>(
      "SELECT status FROM tickets WHERE id = ANY($1::uuid[]) ORDER BY status",
      [[pending.id, confirmed.id]],
    );
    assert.deepEqual(unchangedTickets.rows.map(({ status }) => status), ["confirmed", "pending"],
      "forbidden check-in and cancellation requests leave ticket states unchanged");
    const unauthorizedCheckIns = await query<{ count: string }>(
      "SELECT count(*)::text AS count FROM check_ins WHERE event_id = $1", [event.id],
    );
    assert.equal(Number(unauthorizedCheckIns.rows[0]?.count), 0,
      "a forbidden check-in request does not create a check-in");

    const participantCannotReadOrganizerEvent = await getOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}`, { token: participantToken }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(participantCannotReadOrganizerEvent.status, 403);
    const missingSession = await getOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}`),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(missingSession.status, 401);

    const cancelledEvent = await fixture.createPublishedEvent({ capacity: 2, name: "Cancel before worker" });
    const cancelledPending = await fixture.insertTicket({ eventId: cancelledEvent.id, status: "pending" });
    const paymentJob = await fixture.insertPaymentJob({
      eventId: cancelledEvent.id,
      ticketId: cancelledPending.id,
      approved: true,
      runAt: new Date(Date.now() - 1_000),
    });
    const cancelStartedAt = performance.now();
    const cancelResponse = await cancelOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${cancelledEvent.id}/cancel`, {
        method: "POST",
        token: organizerToken,
      }),
      { params: Promise.resolve({ eventId: cancelledEvent.id }) },
    );
    const cancellationElapsedMs = performance.now() - cancelStartedAt;
    assert.equal(cancelResponse.status, 200);
    assert.ok(cancellationElapsedMs < 10_000,
      `cancellation must complete in under 10 seconds (measured ${Math.round(cancellationElapsedMs)} ms)`);
    const ticketAfterCancel = await query<{ status: string }>(
      "SELECT status FROM tickets WHERE id = $1", [cancelledPending.id],
    );
    assert.equal(ticketAfterCancel.rows[0]?.status, "cancelled");
    const jobAfterCancel = await query<{ status: string; completed_at: Date | null }>(
      "SELECT status, completed_at FROM payment_jobs WHERE id = $1", [paymentJob],
    );
    assert.equal(jobAfterCancel.rows[0]?.status, "completed");
    assert.ok(jobAfterCancel.rows[0]?.completed_at);
    assert.equal(await processOneDuePaymentJob(), false,
      "a worker run after cancellation cannot reopen or reprocess the terminal ticket");

    const publishCancelled = await publishOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${cancelledEvent.id}/publish`, {
        method: "POST",
        token: organizerToken,
      }),
      { params: Promise.resolve({ eventId: cancelledEvent.id }) },
    );
    assert.equal(publishCancelled.status, 409);
    assert.deepEqual(await publishCancelled.json(), { error: "event_cancelled" });
    const editCancelled = await updateOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${cancelledEvent.id}`, {
        method: "PATCH",
        token: organizerToken,
        body: eventBody("Cannot edit cancelled event", 2),
      }),
      { params: Promise.resolve({ eventId: cancelledEvent.id }) },
    );
    assert.equal(editCancelled.status, 409);
    assert.deepEqual(await editCancelled.json(), { error: "event_cancelled" });
    const buyCancelled = await purchaseRoute(
      makeRequest(`http://localhost/api/events/${cancelledEvent.id}/purchases`, {
        method: "POST",
        token: participantToken,
        body: { cardNumber: "4111111111110001" },
      }),
      { params: Promise.resolve({ eventId: cancelledEvent.id }) },
    );
    assert.equal(buyCancelled.status, 404);
    assert.deepEqual(await buyCancelled.json(), { error: "event_not_available" });
  } finally {
    await fixture.cleanup();
  }
});

test("organizer metrics include every ticket state and check-in messages match the contract", async () => {
  const fixture = await createTestFixture();
  try {
    const organizerToken = await loginActor(fixture.organizer);
    const participantToken = await loginActor(fixture.participant);
    const event = await fixture.createPublishedEvent({ capacity: 10 });
    const otherEvent = await fixture.createPublishedEvent({ capacity: 2, name: "Other check-in event" });
    const pending = await fixture.insertTicket({ eventId: event.id, status: "pending", priceCents: 1_200 });
    const confirmedA = await fixture.insertTicket({ eventId: event.id, status: "confirmed", priceCents: 5_000 });
    const confirmedB = await fixture.insertTicket({ eventId: event.id, status: "confirmed", priceCents: 3_000 });
    const declined = await fixture.insertTicket({ eventId: event.id, status: "declined", priceCents: 7_000 });
    const cancelled = await fixture.insertTicket({ eventId: event.id, status: "cancelled", priceCents: 8_000 });
    const refunded = await fixture.insertTicket({ eventId: event.id, status: "refunded", priceCents: 2_500 });
    const foreignTicket = await fixture.insertTicket({ eventId: otherEvent.id, status: "confirmed" });
    assert.ok(declined.id);
    assert.ok(refunded.id);

    const noAuthMetrics = await organizerMetricsRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/metrics`),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(noAuthMetrics.status, 401);
    const participantMetrics = await organizerMetricsRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/metrics`, { token: participantToken }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(participantMetrics.status, 403);

    const metricsResponse = await organizerMetricsRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/metrics`, { token: organizerToken }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(metricsResponse.status, 200);
    const metrics = await metricsResponse.json() as {
      capacity: number; occupied: number; available: number; byStatus: Record<string, number>;
      checkIns: number; grossRevenueCents: number; refundsCents: number; netRevenueCents: number;
    };
    assert.equal(metrics.capacity, 10);
    assert.equal(metrics.occupied, 3, "pending and confirmed tickets occupy capacity");
    assert.equal(metrics.available, 7);
    assert.deepEqual(metrics.byStatus, {
      pending: 1, confirmed: 2, declined: 1, cancelled: 1, refunded: 1,
    });
    assert.equal(metrics.checkIns, 0);
    assert.equal(metrics.grossRevenueCents, 8_000, "revenue includes only confirmed ticket snapshots");
    assert.equal(metrics.refundsCents, 2_500);
    assert.equal(metrics.netRevenueCents, 8_000);

    const checkInRequest = async (ticketCode: string) => organizerCheckInRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/check-in`, {
        method: "POST", token: organizerToken, body: { ticketCode },
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    const invalidTicketResponse = await checkInRequest("NO-SUCH-TICKET");
    assert.equal(invalidTicketResponse.status, 200);
    assert.deepEqual(await invalidTicketResponse.json(), { message: "Ingresso inválido para este evento" });
    const foreignTicketResponse = await checkInRequest(foreignTicket.ticketCode);
    assert.deepEqual(await foreignTicketResponse.json(), { message: "Ingresso inválido para este evento" });
    const pendingCheckIn = await checkInRequest(pending.ticketCode);
    assert.deepEqual(await pendingCheckIn.json(), { message: "Ingresso não confirmado" });
    const nonConfirmedCheckIn = await checkInRequest(cancelled.ticketCode);
    assert.deepEqual(await nonConfirmedCheckIn.json(), { message: "Ingresso não confirmado" });
    const acceptedCheckIn = await checkInRequest(confirmedA.ticketCode);
    assert.deepEqual(await acceptedCheckIn.json(), { message: "Entrada liberada" });
    const duplicateCheckIn = await checkInRequest(confirmedA.ticketCode);
    assert.deepEqual(await duplicateCheckIn.json(), { message: "Ingresso já utilizado" });

    const ticketStatusAfterCheckIn = await query<{ status: string }>(
      "SELECT status FROM tickets WHERE id = $1", [confirmedA.id],
    );
    assert.equal(ticketStatusAfterCheckIn.rows[0]?.status, "confirmed",
      "check-in does not introduce a ticket status transition");
    const metricsAfterCheckIn = await getEventMetrics(fixture.organizer.id, event.id);
    assert.equal(metricsAfterCheckIn.checkIns, 1);

    const otherOrganizer = await fixture.createOrganizer();
    const isolatedMetrics = await organizerMetricsRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/metrics`, {
        token: await loginActor(otherOrganizer),
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(isolatedMetrics.status, 404, "organizer metrics are scoped to the owner");

    const cancelResponse = await cancelOrganizerEventRoute(
      makeRequest(`http://localhost/api/organizer/events/${event.id}/cancel`, {
        method: "POST", token: organizerToken,
      }),
      { params: Promise.resolve({ eventId: event.id }) },
    );
    assert.equal(cancelResponse.status, 200);
    const cancelledEventCheckIn = await checkInRequest(confirmedB.ticketCode);
    assert.deepEqual(await cancelledEventCheckIn.json(), { message: "Evento cancelado" },
      "cancelled-event message precedes the ticket-status check");
  } finally {
    await fixture.cleanup();
  }
});

test("two HTTP concurrency rounds produce exactly five accepted purchases each", async () => {
  const fixture = await createTestFixture();
  try {
    const participantToken = await loginActor(fixture.participant);
    for (let round = 1; round <= 2; round += 1) {
      const event = await fixture.createPublishedEvent({
        capacity: 5,
        name: `HTTP concurrency round ${round}`,
      });
      const responses = await Promise.all(Array.from({ length: 30 }, () => purchaseRoute(
        makeRequest(`http://localhost/api/events/${event.id}/purchases`, {
          method: "POST",
          token: participantToken,
          body: { cardNumber: "4111111111110001" },
        }),
        { params: Promise.resolve({ eventId: event.id }) },
      )));
      const accepted = responses.filter((response) => response.status === 202).length;
      const soldOut = responses.filter((response) => response.status === 409).length;
      assert.equal(accepted, 5, `round ${round}: exactly capacity-many requests must be accepted`);
      assert.equal(soldOut, 25, `round ${round}: every other request must return sold_out`);
      assert.equal(responses.length, 30);
      assert.deepEqual(
        responses.filter((response) => response.status !== 202 && response.status !== 409)
          .map((response) => response.status),
        [],
        `round ${round}: no request may return an unrelated status`,
      );
    }
  } finally {
    await fixture.cleanup();
  }
});
