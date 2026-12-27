import assert from "node:assert/strict";
import test from "node:test";
import { paymentDecisionForCard } from "../../src/modules/tickets/purchase.service.js";
import { purchaseInputSchema } from "../../src/modules/tickets/validation.js";

test("simulated card suffixes produce the documented decisions and delays", () => {
  const cases = [
    { card: "0000000000000001", approved: true, min: 2_000, max: 5_000 },
    { card: "0000000000000002", approved: false, min: 2_000, max: 5_000 },
    { card: "0000000000000003", approved: true, min: 30_000, max: 40_000 },
    { card: "0000000000000004", approved: false, min: 30_000, max: 40_000 },
    { card: "1234567890123456", approved: false, min: 2_000, max: 5_000 },
  ];

  for (const item of cases) {
    const result = paymentDecisionForCard(item.card);
    assert.equal(result.approved, item.approved);
    assert.ok(result.delayMs >= item.min && result.delayMs <= item.max);
  }
});

test("purchase validation normalizes email and rejects malformed or extra card data", () => {
  const valid = purchaseInputSchema.safeParse({
    participantName: "  Jo Silva ",
    participantEmail: " JO@EXAMPLE.COM ",
    cardNumber: "0000000000000001",
  });
  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.participantName, "Jo Silva");
    assert.equal(valid.data.participantEmail, "jo@example.com");
  }

  assert.equal(purchaseInputSchema.safeParse({
    participantName: "Jo Silva",
    participantEmail: "jo@example.com",
    cardNumber: "1234",
  }).success, false);
  assert.equal(purchaseInputSchema.safeParse({
    participantName: "Jo Silva",
    participantEmail: "jo@example.com",
    cardNumber: "0000000000000001",
    unexpected: "not allowed",
  }).success, false);
});
