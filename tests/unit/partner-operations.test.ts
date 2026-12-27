import assert from "node:assert/strict";
import test from "node:test";
import { CHECK_IN_MESSAGES } from "../../src/lib/domain.js";
import { hashApiKey } from "../../src/modules/auth/security.js";
import { assertPartnerTicketId, matchesPartnerApiKey } from "../../src/modules/partner-api/partner-api.service.js";
import { DomainError } from "../../src/lib/errors.js";
import { checkInMessage } from "../../src/modules/operations/operations.service.js";
import { GET as getPartnerTicket } from "../../src/app/api/partner/tickets/[ticketId]/route.js";
import { POST as createPartnerPurchase } from "../../src/app/api/partner/events/[eventId]/purchases/route.js";

test("partner API key verification checks all active hashes without accepting a mismatch", () => {
  const validKey = "unit-test-partner-key";
  const hashes = [hashApiKey("another-unit-test-key"), hashApiKey(validKey)];

  assert.equal(matchesPartnerApiKey(validKey, hashes), true);
  assert.equal(matchesPartnerApiKey("wrong-unit-test-key", hashes), false);
  assert.equal(matchesPartnerApiKey(validKey, []), false);
});

test("partner ticket lookup validates canonical UUID route ids", () => {
  assert.doesNotThrow(() =>
    assertPartnerTicketId("123e4567-e89b-4123-8a16-426614174000"),
  );
  assert.throws(
    () => assertPartnerTicketId("not-a-uuid"),
    (error: unknown) =>
      error instanceof DomainError &&
      error.code === "ticket_not_found" &&
      error.status === 404,
  );
});

test("partner endpoints return unauthorized before parsing bodies or validating route IDs", async () => {
  const purchaseResponse = await createPartnerPurchase(
    new Request("http://localhost/api/partner/events/not-a-uuid/purchases", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{malformed-json",
    }),
    { params: Promise.resolve({ eventId: "not-a-uuid" }) },
  );
  assert.equal(purchaseResponse.status, 401);
  assert.deepEqual(await purchaseResponse.json(), { error: "unauthorized" });

  const ticketResponse = await getPartnerTicket(
    new Request("http://localhost/api/partner/tickets/not-a-uuid"),
    { params: Promise.resolve({ ticketId: "not-a-uuid" }) },
  );
  assert.equal(ticketResponse.status, 401);
  assert.deepEqual(await ticketResponse.json(), { error: "unauthorized" });
});

test("check-in results follow the required precedence and exact messages", () => {
  const cases = [
    {
      eventStatus: "cancelled",
      ticketStatus: null,
      alreadyCheckedIn: true,
      expected: CHECK_IN_MESSAGES.invalid,
    },
    {
      eventStatus: "cancelled",
      ticketStatus: "pending" as const,
      alreadyCheckedIn: true,
      expected: CHECK_IN_MESSAGES.cancelled,
    },
    {
      eventStatus: "published",
      ticketStatus: "pending" as const,
      alreadyCheckedIn: true,
      expected: CHECK_IN_MESSAGES.unconfirmed,
    },
    {
      eventStatus: "published",
      ticketStatus: "confirmed" as const,
      alreadyCheckedIn: true,
      expected: CHECK_IN_MESSAGES.used,
    },
    {
      eventStatus: "published",
      ticketStatus: "confirmed" as const,
      alreadyCheckedIn: false,
      expected: null,
    },
  ];

  for (const item of cases) {
    assert.equal(
      checkInMessage(item.eventStatus, item.ticketStatus, item.alreadyCheckedIn),
      item.expected,
    );
  }
});

test("check-in cancellation precedence is independent of ticket state", () => {
  assert.equal(
    checkInMessage("cancelled", "pending", false),
    CHECK_IN_MESSAGES.cancelled,
  );
  assert.equal(
    checkInMessage("cancelled", "confirmed", true),
    CHECK_IN_MESSAGES.cancelled,
  );
});
