import { expect, test } from "@playwright/test";
import { pool, query } from "../../src/lib/db.js";
import { createTestFixture } from "../helpers/test-fixtures.js";

test.afterAll(async () => {
  await pool.end();
});

test("organizer can open the management URL for their own event", async ({ page }) => {
  const fixture = await createTestFixture();
  try {
    const event = await fixture.createPublishedEvent({ name: "Evento próprio para gestão" });

    await page.goto(`/manage/${event.id}`);
    await page.waitForURL((url) => url.pathname === "/login" && url.searchParams.has("next"));
    await page.getByLabel("E-mail").fill(fixture.organizer.email);
    await page.getByLabel("Senha").fill(fixture.organizer.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL((url) => url.pathname === `/manage/${event.id}`);

    await expect(page.getByRole("heading", { name: event.name })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Métricas" })).toBeVisible();
  } finally {
    await fixture.cleanup();
  }
});

test("participant logs in from checkout and receives a pending ticket", async ({ page }) => {
  const fixture = await createTestFixture();
  try {
    const event = await fixture.createPublishedEvent({
      name: "Compra pelo navegador",
      capacity: 1,
      priceCents: 6_500,
    });

    await page.goto(`/events/${event.id}`);
    await expect(page.getByRole("heading", { name: event.name })).toBeVisible();
    await page.getByLabel("Cartão de teste").fill("4111111111110001");
    await page.getByRole("button", { name: /Continuar/ }).click();
    await page.waitForURL((url) => url.pathname === "/login" && url.searchParams.has("next"));

    await page.getByLabel("E-mail").fill(fixture.participant.email);
    await page.getByLabel("Senha").fill(fixture.participant.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.waitForURL((url) => url.pathname === `/events/${event.id}`);

    await page.getByLabel("Cartão de teste").fill("4111111111110001");
    await page.getByRole("button", { name: /Continuar/ }).click();
    await expect(page.getByText("Pedido recebido · pagamento em processamento")).toBeVisible();
    const ticketCode = page.locator(".ticket-confirmation code");
    await expect(ticketCode).toHaveText(/^[A-F0-9]{24}$/);

    const stored = await query<{ status: string; price_cents: number; ticket_code: string }>(
      `SELECT status, price_cents, ticket_code
       FROM tickets WHERE event_id = $1 AND participant_id = $2`,
      [event.id, fixture.participant.id],
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0]).toMatchObject({ status: "pending", price_cents: 6_500 });
    expect(stored.rows[0]?.ticket_code).toBe(await ticketCode.textContent());
  } finally {
    await fixture.cleanup();
  }
});
