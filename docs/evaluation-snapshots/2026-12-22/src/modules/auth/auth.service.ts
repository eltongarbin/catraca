import type { PoolClient } from "pg";
import type { Principal, UserRole } from "@/lib/domain";
import { query, withTransaction } from "@/lib/db";
import { DomainError } from "@/lib/errors";
import {
  createSessionToken,
  hashPassword,
  hashSessionToken,
  verifyPassword,
} from "./security";

export const SESSION_COOKIE_NAME = "catraca_session";
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
}

interface PrincipalRow {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
}

export interface RegisterParticipantInput {
  displayName: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthenticatedSession {
  principal: Principal;
  token: string;
}

function toPrincipal(row: PrincipalRow): Principal {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
  };
}

async function insertSession(client: PoolClient, userId: string): Promise<string> {
  const token = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await client.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [hashSessionToken(token), userId, expiresAt],
  );
  return token;
}

export async function registerParticipant(input: RegisterParticipantInput): Promise<AuthenticatedSession> {
  const passwordHash = await hashPassword(input.password);
  try {
    return await withTransaction(async (client) => {
      const result = await client.query<PrincipalRow>(
        `INSERT INTO users (email, display_name, password_hash, role)
         VALUES ($1, $2, $3, 'participant')
         RETURNING id, email, display_name, role`,
        [input.email, input.displayName, passwordHash],
      );
      const principal = toPrincipal(result.rows[0]!);
      const token = await insertSession(client, principal.id);
      return { principal, token };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new DomainError("email_in_use", 409);
    throw error;
  }
}

export async function loginParticipant(input: LoginInput): Promise<AuthenticatedSession> {
  const result = await query<UserRow>(
    `SELECT id, email, display_name, password_hash, role
     FROM users WHERE email = $1`,
    [input.email],
  );
  const user = result.rows[0];
  if (!user) {
    // Spend a comparable amount of work when the account is absent so the response
    // does not reveal whether an email address is registered.
    await hashPassword(input.password);
    throw new DomainError("invalid_credentials", 401);
  }
  if (!(await verifyPassword(input.password, user.password_hash))) {
    throw new DomainError("invalid_credentials", 401);
  }

  const principal = toPrincipal(user);
  const token = await withTransaction((client) => insertSession(client, principal.id));
  return { principal, token };
}

export async function resolveSession(token: string | undefined): Promise<Principal | null> {
  if (!token) return null;
  const result = await query<PrincipalRow>(
    `SELECT users.id, users.email, users.display_name, users.role
     FROM sessions
     JOIN users ON users.id = sessions.user_id
     WHERE sessions.token_hash = $1 AND sessions.expires_at > now()`,
    [hashSessionToken(token)],
  );
  return result.rows[0] ? toPrincipal(result.rows[0]) : null;
}

export async function invalidateSession(token: string | undefined): Promise<void> {
  if (!token) return;
  await query("DELETE FROM sessions WHERE token_hash = $1", [hashSessionToken(token)]);
}

export async function requirePrincipal(token: string | undefined): Promise<Principal> {
  const principal = await resolveSession(token);
  if (!principal) throw new DomainError("unauthorized", 401);
  return principal;
}

export async function requireRole(token: string | undefined, role: UserRole): Promise<Principal> {
  const principal = await requirePrincipal(token);
  if (principal.role !== role) throw new DomainError("forbidden", 403);
  return principal;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error
    && error.code === "23505";
}
