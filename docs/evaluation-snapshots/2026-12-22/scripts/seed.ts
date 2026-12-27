import { withTransaction, pool } from "../src/lib/db.js";
import { hashApiKey, hashPassword } from "../src/modules/auth/security.js";

const demoAccounts = [
  {
    email: process.env.ORGANIZER_ONE_EMAIL ?? "organizador1@catraca.local",
    displayName: "Organizador 1",
    password: process.env.ORGANIZER_ONE_PASSWORD ?? "organizador123",
    role: "organizer",
  },
  {
    email: process.env.ORGANIZER_TWO_EMAIL ?? "organizador2@catraca.local",
    displayName: "Organizador 2",
    password: process.env.ORGANIZER_TWO_PASSWORD ?? "organizador123",
    role: "organizer",
  },
  {
    email: process.env.PARTICIPANT_EMAIL ?? "participante@catraca.local",
    displayName: "Participante",
    password: process.env.PARTICIPANT_PASSWORD ?? "participante123",
    role: "participant",
  },
] as const;

async function seed(): Promise<void> {
  if (process.env.CATRACA_ENV === "production" || process.env.NODE_ENV === "production") {
    process.stdout.write("Demo seed skipped in production.\n");
    return;
  }

  const preparedAccounts = await Promise.all(demoAccounts.map(async (account) => ({
    ...account,
    email: account.email.trim().toLowerCase(),
    passwordHash: await hashPassword(account.password),
  })));
  const partnerKey = process.env.PARTNER_API_KEY ?? "local-demo-partner-key-change-me";
  const partnerKeyHash = hashApiKey(partnerKey);

  await withTransaction(async (client) => {
    for (const account of preparedAccounts) {
      await client.query(
        `INSERT INTO users (email, display_name, password_hash, role)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (email) DO NOTHING`,
        [account.email, account.displayName, account.passwordHash, account.role],
      );
    }
    await client.query(
      `INSERT INTO partner_api_keys (key_hash, label)
       VALUES ($1, 'local-demo')
       ON CONFLICT (key_hash) DO NOTHING`,
      [partnerKeyHash],
    );
  });
  process.stdout.write("Local demo seed completed.\n");
}

seed()
  .catch((error: unknown) => {
    console.error("Database seed failed", error instanceof Error ? error.message : "unknown error");
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
